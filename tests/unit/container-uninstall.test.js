import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Container from "../../src/modules/item/mixins/cpr-container.js";
import SystemUtils from "../../src/modules/utils/cpr-systemUtils.js";

vi.mock("../../src/modules/dialog/cpr-dialog.js", () => ({
  cprFormPrompt: vi.fn(),
}));

let items;

function container(
  id,
  type,
  children = [],
  { owned = true, actor = false } = {},
) {
  const document = {
    id,
    type,
    documentName: actor ? "Actor" : "Item",
    isOwned: owned && !actor,
    isEmbedded: owned,
    system: {
      size: 1,
      installedItems: {
        list: children.map((child) => child.id),
        usedSlots: children.length,
      },
    },
    actor: { getOwnedItem: (itemId) => items.get(itemId) },
    getOwnedItem: (itemId) => items.get(itemId),
    update: vi.fn(async (updates) => {
      document.system.installedItems.list =
        updates["system.installedItems.list"];
      document.system.installedItems.usedSlots =
        updates["system.installedItems.usedSlots"];
      return document;
    }),
    uninstallPrograms: vi.fn(),
    unload: vi.fn(),
  };
  Container.call(document);
  items.set(id, document);
  return document;
}

beforeEach(() => {
  items = new Map();
  vi.stubGlobal("game", { ...game, items });
  vi.stubGlobal("foundry", {
    ...foundry,
    applications: { instances: new Map([["items", { render: vi.fn() }]]) },
  });
  vi.spyOn(SystemUtils, "getDocTypesFromMixin").mockImplementation((mixin) => {
    if (mixin === "container")
      return ["cyberware", "cyberdeck", "weapon", "gear"];
    if (mixin === "loadable") return ["weapon"];
    return [];
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("recursive uninstall type boundary (#19)", () => {
  it.each([true, false])(
    "removes same-type cyberware but preserves a nested deck's contents (owned=%s)",
    async (owned) => {
      const program = container("program", "program", [], { owned });
      const upgrade = container("upgrade", "itemUpgrade", [], { owned });
      const deck = container("deck", "cyberdeck", [program, upgrade], {
        owned,
      });
      const socket = container("socket", "cyberware", [deck], { owned });
      const retained = container("retained", "cyberware", [], { owned });
      const arm = container("arm", "cyberware", [socket, retained], { owned });

      await arm.uninstallItems([socket], { recursive: true });

      expect(arm.system.installedItems).toEqual({
        list: ["retained"],
        usedSlots: 1,
      });
      expect(socket.system.installedItems).toEqual({ list: [], usedSlots: 0 });
      expect(deck.system.installedItems).toEqual({
        list: ["program", "upgrade"],
        usedSlots: 2,
      });
      expect(deck.uninstallPrograms).not.toHaveBeenCalled();
      expect(deck.update).not.toHaveBeenCalled();
    },
  );

  it("allows an actor root to begin recursion without treating its actor type as an item type", async () => {
    const deck = container("deck", "cyberdeck");
    const arm = container("arm", "cyberware", [deck]);
    const actor = container("actor", "character", [arm], { actor: true });

    await actor.uninstallItems([arm], { recursive: true });

    expect(actor.system.installedItems.list).toEqual([]);
    expect(arm.system.installedItems.list).toEqual([]);
    expect(deck.update).not.toHaveBeenCalled();
  });

  it("leaves nested same-type items installed when recursion is not requested", async () => {
    const option = container("option", "cyberware");
    const arm = container("arm", "cyberware", [option]);
    const body = container("body", "cyberware", [arm]);

    await body.uninstallItems([arm]);

    expect(body.system.installedItems.list).toEqual([]);
    expect(arm.system.installedItems.list).toEqual(["option"]);
    expect(arm.update).not.toHaveBeenCalled();
  });

  it("preserves the ammunition and load state of a weapon across the boundary", async () => {
    const ammo = container("ammo", "ammo");
    const weapon = container("weapon", "weapon", [ammo]);
    weapon.system.magazine = { value: 7 };
    const arm = container("arm", "cyberware", [weapon]);

    await arm.uninstallItems([weapon], { recursive: true, unloadAmmo: true });

    expect(arm.system.installedItems.list).toEqual([]);
    expect(weapon.system.installedItems.list).toEqual(["ammo"]);
    expect(weapon.system.magazine.value).toBe(7);
    expect(weapon.unload).not.toHaveBeenCalled();
    expect(weapon.update).not.toHaveBeenCalled();
  });
});
