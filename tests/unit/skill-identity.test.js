import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import SystemUtils from "../../src/modules/utils/cpr-systemUtils.js";
import CPRMod from "../../src/modules/rolls/cpr-modifiers.js";
import {
  CORE_SKILLS,
  coreSkillId,
  backfillCoreSkillIdentity,
} from "../../src/modules/utils/skill-identity.js";

const ID = "8yxaK6GbNu59yxKH";
const source = `Compendium.cyberpunk-red-core.internal_skills.Item.${ID}`;
const skill = (name = "Erste Hilfe", extra = {}) => ({
  type: "skill",
  name,
  system: { core: true, level: 2 },
  ...extra,
});
const proven = (name = "Erste Hilfe") =>
  skill(name, {
    _stats: { compendiumSource: source },
  });

describe("proven built-in skill identity", () => {
  it("maps every bundled source ID to its unchanged public key", () => {
    const dir = "src/packs/internal/skills";
    const docs = fs
      .readdirSync(dir)
      .map((f) => yaml.load(fs.readFileSync(path.join(dir, f), "utf8")));
    expect(Object.keys(CORE_SKILLS)).toHaveLength(docs.length);
    for (const doc of docs)
      expect(CORE_SKILLS[doc._id].key).toBe(SystemUtils.slugify(doc.name));
  });

  it("recognizes exact source UUIDs, legacy source IDs and pack documents", () => {
    expect(coreSkillId(proven())).toBe(ID);
    expect(
      coreSkillId(skill("Renamed", { flags: { core: { sourceId: source } } })),
    ).toBe(ID);
    expect(
      coreSkillId(
        skill("Translated", {
          pack: "cyberpunk-red-core.internal_skills",
          id: ID,
        }),
      ),
    ).toBe(ID);
  });

  it("does not infer provenance from names, originalName, core or bare IDs", () => {
    for (const doc of [
      skill("First Aid"),
      skill("Erste Hilfe", {
        flags: { babele: { originalName: "First Aid" } },
      }),
      skill("First Aid", { _id: ID }),
      skill("First Aid", {
        _stats: {
          compendiumSource: source.replace("internal_skills", "custom"),
        },
      }),
    ]) {
      expect(coreSkillId(doc)).toBeNull();
    }
  });

  it("rejects contradictory or invalid identity metadata", () => {
    const otherId = Object.keys(CORE_SKILLS).find((id) => id !== ID);
    expect(
      coreSkillId({
        ...proven(),
        flags: { "cyberpunk-red-core": { coreSkillId: otherId } },
      }),
    ).toBeNull();
    expect(
      coreSkillId({
        ...proven(),
        flags: { "cyberpunk-red-core": { coreSkillId: "invalid" } },
      }),
    ).toBeNull();
    for (const malformed of [[ID], { id: ID }, 123]) {
      expect(
        coreSkillId({
          ...proven(),
          flags: { "cyberpunk-red-core": { coreSkillId: malformed } },
        }),
      ).toBeNull();
    }
    expect(
      coreSkillId(
        skill("First Aid", { _stats: { compendiumSource: [source] } }),
      ),
    ).toBeNull();
  });

  it("backfills idempotently without changing names, IDs, keys or other flags", () => {
    const doc = {
      ...proven(),
      _id: "owned-id",
      flags: { babele: { originalName: "First Aid" } },
      effects: [{ changes: [{ key: "bonuses.firstAid", value: 2 }] }],
    };
    const before = structuredClone(doc);
    expect(backfillCoreSkillIdentity(doc)).toBe(true);
    expect(doc.flags["cyberpunk-red-core"].coreSkillId).toBe(ID);
    expect(backfillCoreSkillIdentity(doc)).toBe(false);
    delete doc.flags["cyberpunk-red-core"];
    expect(doc).toEqual(before);
    const ambiguous = skill();
    const unchanged = structuredClone(ambiguous);
    expect(backfillCoreSkillIdentity(ambiguous)).toBe(false);
    expect(ambiguous).toEqual(unchanged);
  });

  it("keeps canonical and display aliases across module-off and renames", () => {
    const doc = proven();
    backfillCoreSkillIdentity(doc);
    delete doc._stats;
    expect(SystemUtils.GetSkillKeys(doc)).toEqual(["ersteHilfe", "firstAid"]);
    doc.name = "My Medic";
    expect(SystemUtils.GetSkillKeys(doc)).toEqual(["myMedic", "firstAid"]);
    expect(SystemUtils.slugify("Erste Hilfe")).toBe("ersteHilfe");
    doc.pack = "world.saved-skills";
    doc._stats = {
      compendiumSource: "Compendium.world.saved-skills.Item.0000000000000000",
    };
    expect(coreSkillId(doc)).toBe(ID);
  });

  it("keeps custom collisions separate and never guesses a name-only document", () => {
    const builtin = proven();
    const custom = skill("First Aid", { system: { core: false } });
    expect(SystemUtils.GetSkillKeys(builtin, [builtin, custom])).toEqual([
      "ersteHilfe",
    ]);
    expect(SystemUtils.GetSkillKeys(custom, [builtin, custom])).toEqual([
      "firstAid",
    ]);
    expect(SystemUtils.FindSkill([builtin], "First Aid")).toBe(builtin);
    expect(SystemUtils.FindSkill([builtin, custom], "First Aid")).toBe(custom);
    expect(SystemUtils.FindSkill([skill()], "First Aid")).toBeUndefined();
  });

  it("selects each original modifier once and keeps distinct effects stacking", () => {
    const keys = SystemUtils.GetSkillModifierKeys(proven());
    const mods = [
      { key: "bonuses.firstAid", value: 2, id: "one" },
      { key: "bonuses.ersteHilfe", value: 3, id: "two" },
      { key: "bonuses.firstAid", value: 4, id: "three" },
      { key: "bonuses.firstAidHearing", value: 1, id: "four" },
      { key: "bonuses.unrelated", value: 99, id: "five" },
    ];
    const result = CPRMod.getRelevantMods(mods, keys);
    expect(result.map((m) => m.id)).toEqual(["one", "two", "three", "four"]);
    expect(result.reduce((n, m) => n + m.value, 0)).toBe(10);
  });

  it("withholds duplicate and suffix-colliding aliases and carries selected IDs", () => {
    const builtin = { ...proven(), id: "builtin" };
    const duplicate = { ...proven(), id: "duplicate" };
    expect(SystemUtils.GetSkillKeys(builtin, [builtin, duplicate])).toEqual([]);
    expect(
      SystemUtils.FindSkill([builtin, duplicate], "Erste Hilfe"),
    ).toBeUndefined();
    const hearing = {
      ...skill("First Aid Hearing", { system: { core: false } }),
      id: "custom",
    };
    const skills = [builtin, hearing];
    expect(SystemUtils.GetSkillModifierKeys(builtin, skills)).not.toContain(
      "firstAidHearing",
    );
    expect(
      SystemUtils.GetNamedSkillModifierKeys(
        "stale display",
        { itemTypes: { skill: skills } },
        "builtin",
      ),
    ).toContain("firstAid");
  });

  it("keeps native non-add bonus results in the mook editor", () => {
    const builtin = proven();
    const actor = {
      itemTypes: { skill: [builtin] },
      bonuses: { firstAid: 7, ersteHilfe: -1 },
    };
    expect(SystemUtils.GetSkillBonus(builtin, actor)).toBe(6);
    const custom = skill("Medicine", { system: { core: false } });
    expect(
      SystemUtils.GetSkillBonus(custom, {
        itemTypes: { skill: [custom] },
        bonuses: { medicine: 9 },
      }),
    ).toBe(9);
  });

  it("does not resurrect aliases rejected by ambiguous actor-local resolution", () => {
    const skills = [proven("Erste Hilfe"), proven("Emergency Care")];
    expect(
      SystemUtils.GetNamedSkillModifierKeys("First Aid", {
        itemTypes: { skill: skills },
      }),
    ).toEqual([]);
    const custom = [skill("My Skill"), skill("MySkill")];
    expect(
      SystemUtils.GetNamedSkillModifierKeys("mySkill", {
        itemTypes: { skill: custom },
      }),
    ).toEqual([]);
    expect(
      SystemUtils.GetNamedSkillModifierKeys(
        "First Aid",
        { itemTypes: { skill: skills } },
        "deleted-id",
      ),
    ).toEqual([]);
  });

  it("returns one hardened lookup key for each translated attack skill", () => {
    const id = Object.keys(CORE_SKILLS).find(
      (key) => CORE_SKILLS[key].key === "handgun",
    );
    const handgun = skill("Pistole", {
      flags: { "cyberpunk-red-core": { coreSkillId: id } },
      system: { category: "rangedweaponSkills" },
    });
    const actor = {
      itemTypes: { skill: [handgun] },
      system: { weapons: { available: [] } },
    };
    expect([...SystemUtils.GetAttackableSkills(actor)]).toEqual(["handgun"]);
  });
});
