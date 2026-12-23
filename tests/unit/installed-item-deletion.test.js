import { describe, expect, it, vi } from "vitest";

import { planInstalledItemDeletion } from "../../src/modules/item/installed-item-deletion.js";

function item(id, installedItems = [], { type, amount } = {}) {
  return {
    id,
    type,
    system: {
      installedItems: { list: installedItems },
      amount,
    },
  };
}

function actorWith(items) {
  return {
    items,
    getOwnedItem: vi.fn((id) => items.find((entry) => entry.id === id)),
  };
}

describe("planInstalledItemDeletion", () => {
  it("preserves a child still referenced by a parent outside the deletion", () => {
    const actor = actorWith([
      item("weapon-a", ["ammo"]),
      item("weapon-b", ["ammo"]),
      item("ammo", [], { type: "ammo", amount: 0 }),
    ]);

    expect(planInstalledItemDeletion(actor, ["weapon-a", "ammo"])).toEqual([
      "weapon-a",
    ]);
  });

  it("deletes empty reference ammo and actual installs with their parent", () => {
    const actor = actorWith([
      item("weapon", ["ammo", "upgrade"]),
      item("ammo", [], { type: "ammo", amount: 0 }),
      item("upgrade", [], { type: "itemUpgrade", amount: 1 }),
    ]);

    expect(
      planInstalledItemDeletion(actor, ["weapon", "ammo", "upgrade"]),
    ).toEqual(["weapon", "ammo", "upgrade"]);
  });

  it("keeps spare rounds when their referencing weapon is deleted", () => {
    const actor = actorWith([
      item("weapon", ["ammo"]),
      item("ammo", [], { type: "ammo", amount: 30 }),
    ]);

    expect(planInstalledItemDeletion(actor, ["weapon", "ammo"])).toEqual([
      "weapon",
    ]);
  });

  it("does not block an explicit deletion of the installed item itself", () => {
    const actor = actorWith([
      item("weapon", ["ammo"]),
      item("ammo", [], { type: "ammo", amount: 30 }),
    ]);

    expect(planInstalledItemDeletion(actor, ["ammo"])).toEqual(["ammo"]);
  });
});
