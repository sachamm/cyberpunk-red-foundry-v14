import { describe, expect, it } from "vitest";
import {
  CORE_SKILLS,
  coreSkillId,
} from "../../src/modules/utils/skill-identity.js";
import {
  CONFIRMATION_FLAG,
  GM_REPAIR_SOURCE,
  SYSTEM_ID,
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
});
