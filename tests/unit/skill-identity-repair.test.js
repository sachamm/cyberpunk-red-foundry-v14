import { describe, expect, it } from "vitest";
import {
  CORE_SKILLS,
  coreSkillId,
} from "../../src/modules/utils/skill-identity.js";
import {
  CONFIRMATION_FLAG,
  GM_REPAIR_SOURCE,
  SYSTEM_ID,
  applySkillIdentityUpdates,
  auditWorldSkills,
  filterAuditRecords,
  getCoreSkillChoices,
  inspectSkillIdentity,
  makeRecordKey,
  planSkillIdentityRepairs,
  planSkillIdentityUndo,
} from "../../src/modules/utils/skill-identity-repair.js";

const FIRST_AID_ID = "8yxaK6GbNu59yxKH";
const ACCOUNTING_ID = "NafrVs2glkn6Ud82";
const FIRST_AID_SOURCE = `Compendium.${SYSTEM_ID}.internal_skills.Item.${FIRST_AID_ID}`;
const ACCOUNTING_SOURCE = `Compendium.${SYSTEM_ID}.internal_skills.Item.${ACCOUNTING_ID}`;

function makeSkill(overrides = {}) {
  return {
    id: "skill-1",
    type: "skill",
    name: "Erste Hilfe",
    system: { core: true, level: 4 },
    _stats: {},
    flags: {},
    ...overrides,
  };
}

describe("GM-reviewed historical skill identity repair logic", () => {
  it("audits unresolved core, custom/unknown, proven, GM-confirmed, and conflicting skills read-only", () => {
    const unresolvedCore = makeSkill({
      id: "u1",
      name: "Erste Hilfe",
      system: { core: true, level: 3 },
      flags: { babele: { originalName: "First Aid" } },
    });
    const customLooking = makeSkill({
      id: "c1",
      name: "First Aid",
      system: { core: false, level: 5 },
    });
    const proven = makeSkill({
      id: "p1",
      name: "Accounting",
      system: { core: true, level: 2 },
      _stats: { compendiumSource: ACCOUNTING_SOURCE },
    });
    const conflicting = makeSkill({
      id: "x1",
      name: "Conflicted",
      system: { core: true, level: 1 },
      _stats: { compendiumSource: FIRST_AID_SOURCE },
      flags: { [SYSTEM_ID]: { coreSkillId: ACCOUNTING_ID } },
    });
    const invalidFlag = makeSkill({
      id: "x2",
      name: "Malformed",
      system: { core: true, level: 1 },
      flags: { [SYSTEM_ID]: { coreSkillId: "not-a-valid-id" } },
    });
    const worldSkill = makeSkill({
      id: "w1",
      name: "Welt Erste Hilfe",
      system: { core: true, level: 0 },
    });

    const actor = {
      id: "actor-1",
      name: "V",
      type: "character",
      itemTypes: {
        skill: [
          unresolvedCore,
          customLooking,
          proven,
          conflicting,
          invalidFlag,
        ],
      },
    };
    const beforeActor = structuredClone(actor);
    const beforeWorld = structuredClone(worldSkill);

    const { records, counts } = auditWorldSkills({
      actors: [actor],
      items: [worldSkill],
    });

    // Audit must never mutate input documents.
    expect(actor).toEqual(beforeActor);
    expect(worldSkill).toEqual(beforeWorld);

    expect(counts).toEqual({
      total: 6,
      unresolved: 2,
      conflicts: 2,
      customOrUnknown: 1,
      confirmed: 0,
      proven: 1,
    });

    const byId = new Map(records.map((r) => [r.itemId, r]));
    expect(byId.get("u1")).toMatchObject({
      status: "unresolved-core",
      reasonCode: "missing-provenance-core",
      repairable: true,
      undoable: false,
      ownerType: "actor",
      ownerId: "actor-1",
      ownerName: "V",
    });
    expect(byId.get("u1").suggestions).toEqual([
      { id: FIRST_AID_ID, name: "First Aid", matchedOn: "babeleOriginalName" },
    ]);
    expect(byId.get("c1")).toMatchObject({
      status: "custom-or-unknown",
      reasonCode: "missing-provenance-custom",
      repairable: true,
      undoable: false,
    });
    expect(byId.get("p1")).toMatchObject({
      status: "proven",
      provenId: ACCOUNTING_ID,
      repairable: false,
      undoable: false,
    });
    expect(byId.get("x1")).toMatchObject({
      status: "conflict",
      reasonCode: "conflicting-provenance",
      repairable: false,
      undoable: false,
    });
    expect(byId.get("x2")).toMatchObject({
      status: "conflict",
      reasonCode: "invalid-provenance",
      repairable: false,
      undoable: false,
    });

    // Default unresolved scope hides proven and custom-or-unknown, while "all" exposes custom-looking records.
    expect(
      filterAuditRecords(records, { scope: "unresolved" }).map((r) => r.itemId),
    ).toEqual(["x1", "u1", "x2", "w1"]);
    expect(
      filterAuditRecords(records, { scope: "all" }).map((r) => r.itemId),
    ).toContain("c1");
  });

  it("uses localized names as non-binding search suggestions only", () => {
    const localize = (key) =>
      key === "CPR.global.itemType.skill.firstAid" ? "Erste Hilfe" : key;
    const choices = getCoreSkillChoices(localize);
    expect(choices.find((c) => c.id === FIRST_AID_ID)?.label).toBe(
      "First Aid (Erste Hilfe)",
    );

    const skill = makeSkill({ id: "t1", name: "Erste Hilfe" });
    const record = inspectSkillIdentity(skill, { localize });
    expect(record.provenId).toBeNull();
    expect(record.status).toBe("unresolved-core");
    expect(record.suggestions).toEqual([
      { id: FIRST_AID_ID, name: "First Aid", matchedOn: "localizedName" },
    ]);

    // Empty selection (leave unchanged) produces zero updates even when a suggestion matches.
    const plan = planSkillIdentityRepairs([record], { [record.recordKey]: "" });
    expect(plan.updates).toEqual([]);
    expect(plan.rejected).toEqual([]);
    expect(plan.skipped).toEqual([]);
  });

  it("plans exact metadata-only updates, rejects conflicts, and skips repeated applications", () => {
    const unresolved = makeSkill({ id: "u1", name: "Erste Hilfe" });
    const conflicting = makeSkill({
      id: "x1",
      name: "Conflicted",
      _stats: { compendiumSource: FIRST_AID_SOURCE },
      flags: { [SYSTEM_ID]: { coreSkillId: ACCOUNTING_ID } },
    });
    const proven = makeSkill({
      id: "p1",
      name: "Accounting",
      _stats: { compendiumSource: ACCOUNTING_SOURCE },
    });
    const alreadyRepaired = makeSkill({
      id: "r1",
      name: "Renamed Med",
      flags: {
        [SYSTEM_ID]: {
          coreSkillId: FIRST_AID_ID,
          [CONFIRMATION_FLAG]: {
            source: GM_REPAIR_SOURCE,
            coreSkillId: FIRST_AID_ID,
            confirmedBy: "gm-1",
            confirmedByName: "GM",
            confirmedAt: "2026-12-07T00:00:00.000Z",
          },
        },
      },
    });

    const { records } = auditWorldSkills({
      actors: [
        {
          id: "a1",
          name: "Johnny",
          type: "character",
          itemTypes: {
            skill: [unresolved, conflicting, proven, alreadyRepaired],
          },
        },
      ],
    });

    const plan = planSkillIdentityRepairs(
      records,
      {
        [makeRecordKey("actor", "a1", "u1")]: FIRST_AID_ID,
        [makeRecordKey("actor", "a1", "x1")]: FIRST_AID_ID,
        [makeRecordKey("actor", "a1", "p1")]: FIRST_AID_ID,
        [makeRecordKey("actor", "a1", "r1")]: FIRST_AID_ID,
      },
      {
        userId: "gm-1",
        userName: "GM",
        confirmedAt: "2026-12-07T16:00:00.000Z",
      },
    );

    expect(plan.updates).toHaveLength(1);
    expect(plan.updates[0].updateData).toEqual({
      _id: "u1",
      [`flags.${SYSTEM_ID}.coreSkillId`]: FIRST_AID_ID,
      [`flags.${SYSTEM_ID}.${CONFIRMATION_FLAG}`]: {
        source: GM_REPAIR_SOURCE,
        coreSkillId: FIRST_AID_ID,
        confirmedBy: "gm-1",
        confirmedByName: "GM",
        confirmedAt: "2026-12-07T16:00:00.000Z",
      },
    });
    // Ensure only _id and the two identity flags are ever written.
    expect(Object.keys(plan.updates[0].updateData).sort()).toEqual([
      "_id",
      `flags.${SYSTEM_ID}.coreSkillId`,
      `flags.${SYSTEM_ID}.${CONFIRMATION_FLAG}`,
    ]);

    expect(plan.rejected.map((r) => [r.record.itemId, r.reasonCode])).toEqual([
      ["x1", "conflicting-provenance"],
      ["p1", "existing-provenance-conflict"],
    ]);
    expect(plan.skipped.map((s) => [s.record.itemId, s.reasonCode])).toEqual([
      ["r1", "already-mapped"],
    ]);
  });

  it("plans undo only for GM-repaired records and removes only repair-added metadata", () => {
    const repaired = makeSkill({
      id: "r1",
      name: "Erste Hilfe",
      flags: {
        babele: { originalName: "First Aid" },
        [SYSTEM_ID]: {
          coreSkillId: FIRST_AID_ID,
          [CONFIRMATION_FLAG]: {
            source: GM_REPAIR_SOURCE,
            coreSkillId: FIRST_AID_ID,
            confirmedBy: "gm-1",
            confirmedByName: "GM",
            confirmedAt: "2026-12-07T16:00:00.000Z",
          },
        },
      },
    });
    const proven = makeSkill({
      id: "p1",
      name: "First Aid",
      _stats: { compendiumSource: FIRST_AID_SOURCE },
    });

    expect(coreSkillId(repaired)).toBe(FIRST_AID_ID);

    const { records } = auditWorldSkills({
      actors: [
        {
          id: "a1",
          name: "V",
          type: "character",
          itemTypes: { skill: [repaired, proven] },
        },
      ],
    });

    const undoPlan = planSkillIdentityUndo(records, [
      makeRecordKey("actor", "a1", "r1"),
      makeRecordKey("actor", "a1", "p1"),
    ]);

    expect(undoPlan.updates).toHaveLength(1);
    expect(undoPlan.updates[0].updateData).toEqual({
      _id: "r1",
      [`flags.${SYSTEM_ID}.-=coreSkillId`]: null,
      [`flags.${SYSTEM_ID}.-=${CONFIRMATION_FLAG}`]: null,
    });
    expect(undoPlan.rejected).toHaveLength(1);
    expect(undoPlan.rejected[0].reasonCode).toBe("not-gm-repaired");
  });

  it("includes every CORE_SKILLS entry in choices", () => {
    const choices = getCoreSkillChoices();
    expect(choices).toHaveLength(Object.keys(CORE_SKILLS).length);
  });

  it("audits unlinked scene token actors with scene/token keys while deduplicating linked tokens", () => {
    const sharedSkillBase = makeSkill({
      id: "shared-1",
      name: "Erste Hilfe",
      system: { core: true, level: 2 },
    });
    const sharedSkillTokenA = makeSkill({
      id: "shared-1",
      name: "Erste Hilfe",
      system: { core: true, level: 4 },
    });
    const tokenOnlySkill = makeSkill({
      id: "tok-only-1",
      name: "Feldmedizin",
      system: { core: true, level: 5 },
      flags: { babele: { originalName: "First Aid" } },
    });
    const tokenCustomSkill = makeSkill({
      id: "tok-custom-1",
      name: "First Aid",
      system: { core: false, level: 3 },
    });
    const sharedSkillTokenB = makeSkill({
      id: "shared-1",
      name: "Erste Hilfe",
      system: { core: true, level: 6 },
    });

    const directoryActor = {
      id: "base-actor-1",
      name: "Street Doc",
      type: "mook",
      itemTypes: { skill: [sharedSkillBase] },
    };

    const scene = {
      id: "scene-1",
      name: "Night Market",
      tokens: [
        {
          id: "tok-unlinked-a",
          name: "Doc Alpha",
          actorId: "base-actor-1",
          actorLink: false,
          actor: {
            id: "base-actor-1",
            name: "Doc Alpha",
            type: "mook",
            isToken: true,
            itemTypes: {
              skill: [sharedSkillTokenA, tokenOnlySkill, tokenCustomSkill],
            },
          },
        },
        {
          id: "tok-unlinked-b",
          name: "Doc Beta",
          actorId: "base-actor-1",
          actorLink: false,
          actor: {
            id: "base-actor-1",
            name: "Doc Beta",
            type: "mook",
            isToken: true,
            itemTypes: { skill: [sharedSkillTokenB] },
          },
        },
        {
          id: "tok-linked",
          name: "Linked Doc",
          actorId: "base-actor-1",
          actorLink: true,
          actor: directoryActor,
        },
        {
          id: "tok-broken",
          name: "Missing Source",
          actorId: "deleted-actor",
          actorLink: false,
          actor: null,
        },
      ],
    };

    const { records, counts } = auditWorldSkills({
      actors: [directoryActor],
      items: [],
      scenes: [scene],
    });

    expect(counts).toEqual({
      total: 5,
      unresolved: 4,
      conflicts: 0,
      customOrUnknown: 1,
      confirmed: 0,
      proven: 0,
    });

    const keys = records.map((r) => r.recordKey);
    expect(keys).toContain(makeRecordKey("actor", "base-actor-1", "shared-1"));
    expect(keys).toContain(
      makeRecordKey(
        "token",
        { sceneId: "scene-1", tokenId: "tok-unlinked-a" },
        "shared-1",
      ),
    );
    expect(keys).toContain(
      makeRecordKey(
        "token",
        { sceneId: "scene-1", tokenId: "tok-unlinked-a" },
        "tok-only-1",
      ),
    );
    expect(keys).toContain(
      makeRecordKey(
        "token",
        { sceneId: "scene-1", tokenId: "tok-unlinked-a" },
        "tok-custom-1",
      ),
    );
    expect(keys).toContain(
      makeRecordKey(
        "token",
        { sceneId: "scene-1", tokenId: "tok-unlinked-b" },
        "shared-1",
      ),
    );
    // Linked token must never be duplicated into token:* records.
    expect(keys.some((k) => k.includes("tok-linked"))).toBe(false);

    const tokenOnlyRecord = records.find(
      (r) =>
        r.recordKey ===
        makeRecordKey(
          "token",
          { sceneId: "scene-1", tokenId: "tok-unlinked-a" },
          "tok-only-1",
        ),
    );
    expect(tokenOnlyRecord).toMatchObject({
      ownerType: "token",
      sceneId: "scene-1",
      sceneName: "Night Market",
      tokenId: "tok-unlinked-a",
      tokenName: "Doc Alpha",
      ownerName: "Doc Alpha (Night Market)",
      status: "unresolved-core",
      repairable: true,
    });

    // Search matches scene name and token name.
    expect(
      filterAuditRecords(records, { scope: "all", search: "Night Market" }),
    ).toHaveLength(4);
    expect(
      filterAuditRecords(records, { scope: "all", search: "Doc Beta" }).map(
        (r) => r.recordKey,
      ),
    ).toEqual([
      makeRecordKey(
        "token",
        { sceneId: "scene-1", tokenId: "tok-unlinked-b" },
        "shared-1",
      ),
    ]);
  });

  it("routes token repair and undo updates strictly to the targeted synthetic actor", async () => {
    const dirUpdates = [];
    const tokenAUpdates = [];
    const tokenBUpdates = [];
    const linkedUpdates = [];

    const directoryActor = {
      id: "base-actor-1",
      name: "Street Doc",
      type: "mook",
      isToken: false,
      itemTypes: {
        skill: [makeSkill({ id: "shared-1", name: "Erste Hilfe" })],
      },
      async updateEmbeddedDocuments(docType, updates) {
        dirUpdates.push({ docType, updates });
      },
    };

    const tokenAActor = {
      id: "base-actor-1",
      name: "Doc Alpha",
      type: "mook",
      isToken: true,
      itemTypes: {
        skill: [
          makeSkill({ id: "shared-1", name: "Erste Hilfe" }),
          makeSkill({ id: "tok-only-1", name: "Feldmedizin" }),
        ],
      },
      async updateEmbeddedDocuments(docType, updates) {
        tokenAUpdates.push({ docType, updates });
      },
    };

    const tokenBActor = {
      id: "base-actor-1",
      name: "Doc Beta",
      type: "mook",
      isToken: true,
      itemTypes: {
        skill: [makeSkill({ id: "shared-1", name: "Erste Hilfe" })],
      },
      async updateEmbeddedDocuments(docType, updates) {
        tokenBUpdates.push({ docType, updates });
      },
    };

    const tokenA = {
      id: "tok-a",
      name: "Doc Alpha",
      actorId: "base-actor-1",
      actorLink: false,
      actor: tokenAActor,
    };
    const tokenB = {
      id: "tok-b",
      name: "Doc Beta",
      actorId: "base-actor-1",
      actorLink: false,
      actor: tokenBActor,
    };
    const linkedToken = {
      id: "tok-linked",
      name: "Linked Doc",
      actorId: "base-actor-1",
      actorLink: true,
      actor: {
        ...directoryActor,
        async updateEmbeddedDocuments(docType, updates) {
          linkedUpdates.push({ docType, updates });
        },
      },
    };

    const scene = {
      id: "scene-1",
      name: "Night Market",
      tokens: [tokenA, tokenB, linkedToken],
    };

    const { records } = auditWorldSkills({
      actors: [directoryActor],
      items: [],
      scenes: [scene],
    });

    const tokenASharedKey = makeRecordKey(
      "token",
      { sceneId: "scene-1", tokenId: "tok-a" },
      "shared-1",
    );
    const tokenAOnlyKey = makeRecordKey(
      "token",
      { sceneId: "scene-1", tokenId: "tok-a" },
      "tok-only-1",
    );

    const repairPlan = planSkillIdentityRepairs(
      records,
      {
        [tokenASharedKey]: FIRST_AID_ID,
        [tokenAOnlyKey]: ACCOUNTING_ID,
      },
      {
        userId: "gm-1",
        userName: "GM",
        confirmedAt: "2026-12-07T18:00:00.000Z",
      },
    );

    expect(repairPlan.updates).toHaveLength(2);
    expect(repairPlan.updates[0]).toMatchObject({
      ownerType: "token",
      sceneId: "scene-1",
      tokenId: "tok-a",
    });

    const resolvers = {
      getActor: (actorId) =>
        actorId === directoryActor.id ? directoryActor : null,
      getToken: (sceneId, tokenId) => {
        if (sceneId !== "scene-1") return null;
        return scene.tokens.find((t) => t.id === tokenId) ?? null;
      },
      updateWorldItems: async () => {},
    };

    const applied = await applySkillIdentityUpdates(
      repairPlan.updates,
      resolvers,
    );
    expect(applied).toBe(2);
    expect(tokenAUpdates).toHaveLength(1);
    expect(tokenAUpdates[0].docType).toBe("Item");
    expect(tokenAUpdates[0].updates.map((u) => u._id)).toEqual([
      "shared-1",
      "tok-only-1",
    ]);
    expect(dirUpdates).toEqual([]);
    expect(tokenBUpdates).toEqual([]);
    expect(linkedUpdates).toEqual([]);

    // Now simulate post-repair state on tokenA and verify undo targets only tokenA.
    const repairedTokenA = {
      ...tokenA,
      actor: {
        ...tokenAActor,
        itemTypes: {
          skill: [
            makeSkill({
              id: "shared-1",
              name: "Erste Hilfe",
              flags: {
                [SYSTEM_ID]: {
                  coreSkillId: FIRST_AID_ID,
                  [CONFIRMATION_FLAG]: {
                    source: GM_REPAIR_SOURCE,
                    coreSkillId: FIRST_AID_ID,
                    confirmedBy: "gm-1",
                    confirmedByName: "GM",
                    confirmedAt: "2026-12-07T18:00:00.000Z",
                  },
                },
              },
            }),
          ],
        },
      },
    };
    const { records: postRepairRecords } = auditWorldSkills({
      actors: [directoryActor],
      items: [],
      scenes: [{ ...scene, tokens: [repairedTokenA, tokenB, linkedToken] }],
    });

    const undoPlan = planSkillIdentityUndo(postRepairRecords, [
      tokenASharedKey,
    ]);
    expect(undoPlan.updates).toHaveLength(1);
    expect(undoPlan.updates[0]).toMatchObject({
      ownerType: "token",
      sceneId: "scene-1",
      tokenId: "tok-a",
    });

    const undone = await applySkillIdentityUpdates(undoPlan.updates, {
      ...resolvers,
      getToken: (sceneId, tokenId) =>
        sceneId === "scene-1" && tokenId === "tok-a" ? repairedTokenA : null,
    });
    expect(undone).toBe(1);
    expect(tokenAUpdates).toHaveLength(2);
    expect(tokenAUpdates[1].updates).toEqual([
      {
        _id: "shared-1",
        [`flags.${SYSTEM_ID}.-=coreSkillId`]: null,
        [`flags.${SYSTEM_ID}.-=${CONFIRMATION_FLAG}`]: null,
      },
    ]);
    expect(dirUpdates).toEqual([]);
    expect(tokenBUpdates).toEqual([]);
    expect(linkedUpdates).toEqual([]);
  });
});
