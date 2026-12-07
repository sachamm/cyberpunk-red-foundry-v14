import { afterEach, expect, it, vi } from "vitest";

vi.hoisted(() => {
  globalThis.Item = class {
    constructor(data) {
      Object.assign(this, structuredClone(data));
    }
    toCompendium(_pack, options = {}) {
      const data = structuredClone(this);
      delete data._stats?.compendiumSource;
      if (options.clearFlags) data.flags = {};
      return data;
    }
  };
});
vi.mock("../../src/modules/rolls/cpr-rolls.js", () => ({}));
vi.mock("../../src/modules/dialog/cpr-dialog.js", () => ({
  cprFormPrompt: vi.fn(),
  cprConfirm: vi.fn(),
}));
import CPRItem from "../../src/modules/item/cpr-item.js";
import SystemUtils from "../../src/modules/utils/cpr-systemUtils.js";
import { coreSkillId } from "../../src/modules/utils/skill-identity.js";

const ID = "8yxaK6GbNu59yxKH";
const source = () => ({
  type: "skill",
  _id: "world-skill",
  name: "Erste Hilfe",
  system: { core: true },
  flags: { babele: { originalName: "First Aid" } },
  _stats: {
    compendiumSource: `Compendium.cyberpunk-red-core.internal_skills.Item.${ID}`,
  },
});
afterEach(() => vi.restoreAllMocks());

it("preserves proven identity at export when Foundry clears compendiumSource, without mutating the source", () => {
  vi.spyOn(SystemUtils, "getDocTypesFromMixin").mockReturnValue([]);
  const data = source();
  const document = new CPRItem(data);
  const exported = document.toCompendium();
  expect(exported._stats.compendiumSource).toBeUndefined();
  expect(exported.flags["cyberpunk-red-core"]?.coreSkillId).toBe(ID);
  expect({ ...document }).toEqual(data);
  exported._stats.compendiumSource =
    "Compendium.world.saved-skills.Item.0000000000000000";
  expect(coreSkillId(exported)).toBe(ID);
});

it("does not stamp an unproven or contradictory export and honors clearFlags", () => {
  vi.spyOn(SystemUtils, "getDocTypesFromMixin").mockReturnValue([]);
  const unproven = source();
  delete unproven._stats.compendiumSource;
  const contradictory = source();
  contradictory.flags["cyberpunk-red-core"] = { coreSkillId: "invalid" };
  for (const data of [unproven, contradictory])
    expect(new CPRItem(data).toCompendium().flags).toEqual(data.flags);
  expect(
    new CPRItem(source()).toCompendium(null, { clearFlags: true }).flags,
  ).toEqual({});
});
