import { afterEach, expect, it, vi } from "vitest";
vi.mock("../../src/modules/rolls/cpr-rolls.js", () => ({
  rollTypes: {
    ATTACK: "attack",
    AUTOFIRE: "autofire",
    SUPPRESSIVE: "suppressive",
  },
}));
vi.mock("../../src/modules/chat/cpr-chat.js", () => ({ default: {} }));
import Attackable from "../../src/modules/item/mixins/cpr-attackable.js";
import SystemUtils from "../../src/modules/utils/cpr-systemUtils.js";
import CPRMacro from "../../src/modules/utils/cpr-macros.js";

afterEach(() => vi.restoreAllMocks());
it("stops a missing or ambiguous weapon skill cleanly before creating a roll", () => {
  const message = vi
    .spyOn(SystemUtils, "DisplayMessage")
    .mockResolvedValue(undefined);
  const weapon = { name: "Pistol", system: { weaponSkill: "Handgun" } };
  Attackable.call(weapon);
  const skill = { name: "Handgun", type: "skill", system: { core: false } };
  for (const skills of [[], [skill, { ...skill }]]) {
    expect(
      weapon._createAttackRoll("attack", { itemTypes: { skill: skills } }),
    ).toBeNull();
  }
  expect(message).toHaveBeenCalledTimes(2);
  expect(message).toHaveBeenCalledWith("error", "CPR.noskillbythatname");
});

it("attack macros stop before prompts, confirmation or fire flags when no skill resolves", async () => {
  const weapon = {
    name: "Pistol",
    type: "weapon",
    _id: "pistol",
    createRoll: vi.fn(() => null),
    confirmRoll: vi.fn(),
  };
  const actor = { items: [weapon], getFlag: vi.fn(), setFlag: vi.fn() };
  vi.stubGlobal("ChatMessage", { getSpeaker: () => ({ actor: "actor" }) });
  const prior = game.actors;
  game.actors = { get: () => actor };
  try {
    for (const skipPrompt of [false, true])
      await CPRMacro.rollItemMacro("Pistol", {
        skipPrompt,
        rollType: "autofire",
      });
    expect(actor.setFlag).not.toHaveBeenCalled();
    expect(weapon.confirmRoll).not.toHaveBeenCalled();
  } finally {
    game.actors = prior;
    vi.unstubAllGlobals();
  }
});
