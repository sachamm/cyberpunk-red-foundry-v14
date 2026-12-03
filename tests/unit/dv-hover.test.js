import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearDvTableCache,
  getRangeDv,
  getDvRanges,
  getWeaponDvs,
  getRangedDistance,
} from "../../src/modules/utils/cpr-dv.js";
import { CPRDvHoverDisplay } from "../../src/modules/canvas/cpr-dv-hover.js";

let pack;
let worldTables;
let source;
let target;

function table(name, dv = "13", end = 6) {
  return {
    name,
    testUserPermission: () => true,
    results: [{ type: "text", range: [0, end], description: dv }],
  };
}

function weapon(id, options = {}) {
  return {
    id,
    name: id,
    system: { isRanged: true, dvTable: "DV Pistol", ...options },
  };
}

beforeEach(() => {
  clearDvTableCache();
  worldTables = [table("DV Pistol"), table("DV Pistol (Autofire)", "20")];
  pack = {
    getIndex: vi.fn(async () => [{ _id: "table", name: "DV Custom" }]),
    getDocument: vi.fn(async () => table("DV Custom", "17")),
  };
  vi.stubGlobal("game", {
    system: { id: "cyberpunk-red-core" },
    user: { isGM: false },
    settings: {
      get: vi.fn((_system, key) =>
        key === "dvHoverDisplay" ? true : "configured-pack",
      ),
    },
    tables: {
      getName: (name) => worldTables.find((entry) => entry.name === name),
    },
    packs: new Map([["configured-pack", pack]]),
    i18n: {
      localize: (key) =>
        ({
          "CPR.global.itemType.skill.autofire": "Autofire",
          "CPR.dvHover.outOfRange": "Out of range",
          "CPR.dvHover.tableUnavailable": "DV table unavailable",
        })[key] ?? key,
      format: (key, data) =>
        key === "CPR.dvHover.weaponDv"
          ? `${data.name}: ${data.dv}`
          : `${data.name} (${data.autofire})`,
    },
  });
  const token = (id) => ({
    id,
    visible: true,
    isOwner: true,
    w: 100,
    center: { x: 100, y: 100 },
    document: { elevation: 0, parent: { id: "scene" }, hidden: false },
    actor: {
      type: "character",
      system: { weapons: { equipped: [weapon("Pistol")] } },
    },
    addChild: vi.fn((text) => text),
  });
  source = token("source");
  target = token("target");
  target.center = { x: 300, y: 100 };
  game.combat = { started: true, combatant: { token: { object: source } } };
  vi.stubGlobal("canvas", {
    ready: true,
    scene: { id: "scene" },
    grid: { measurePath: vi.fn(() => ({ distance: 4, cost: 50 })) },
  });
  vi.stubGlobal("CONFIG", { canvasTextStyle: { clone: () => ({}) } });
  vi.stubGlobal("foundry", {
    canvas: {
      containers: {
        PreciseText: class {
          constructor(text) {
            this.text = text;
          }
          anchor = { set: vi.fn() };
          position = { set: vi.fn() };
          destroy = vi.fn();
        },
      },
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("shared DV tables", () => {
  it.each([
    [0, "13"],
    [6, "13"],
    [6.000000001, "13"],
    [6.01, "15"],
    [6.5, "15"],
    [7, "15"],
    [12, "15"],
    [12.01, null],
    [-1, null],
    [NaN, null],
  ])(
    "resolves distance %s with ruler precision and continuous range bands",
    (distance, dv) => {
      expect(
        getRangeDv({ "0_6": "13", "7_12": { description: "15" } }, distance),
      ).toBe(dv);
    },
  );
  it("does not report unavailable range entries as numeric DVs", () => {
    for (const value of ["", "—", "N/A", "0", null])
      expect(getRangeDv({ "0_6": value }, 4)).toBeNull();
  });
  it("prefers readable imported custom tables over compendium tables", async () => {
    worldTables.push(table("DV Custom", "19"));
    expect(getRangeDv(await getDvRanges("DV Custom"), 4)).toBe("19");
    expect(pack.getDocument).not.toHaveBeenCalled();
  });
  it("does not disclose a private custom table", async () => {
    worldTables[0].testUserPermission = () => false;
    expect(await getDvRanges("DV Pistol")).toBeNull();
  });
  it("shares concurrent loads and invalidates compendium data", async () => {
    const results = await Promise.all([
      getDvRanges("DV Custom"),
      getDvRanges("DV Custom"),
    ]);
    expect(results[0]).toEqual({ "0_6": "17" });
    expect(pack.getDocument).toHaveBeenCalledTimes(1);
    clearDvTableCache();
    await getDvRanges("DV Custom");
    expect(pack.getDocument).toHaveBeenCalledTimes(2);
  });
  it("falls back to the system pack when the configured pack is missing", async () => {
    game.packs = new Map([["cyberpunk-red-core.internal_dv-tables", pack]]);
    expect(await getDvRanges("DV Custom")).toEqual({ "0_6": "17" });
  });
  it("handles missing tables and retries failed pack loads", async () => {
    expect(await getDvRanges("Absent")).toBeNull();
    pack.getDocument.mockRejectedValueOnce(new Error("permission denied"));
    expect(await getDvRanges("DV Custom")).toBeNull();
    expect(await getDvRanges("DV Custom")).toEqual({ "0_6": "17" });
  });
  it("uses scene distance and elevation rather than terrain movement cost", () => {
    source.document.elevation = 6;
    expect(getRangedDistance(source, target)).toBe(4);
    expect(canvas.grid.measurePath).toHaveBeenCalledWith([
      { x: 100, y: 100, elevation: 6 },
      { x: 300, y: 100, elevation: 0 },
    ]);
  });
  it("enumerates equipped ranged weapons, cyberweapons, attachments, and Autofire", async () => {
    const smg = weapon("SMG", { fireModes: { autoFire: 3 } });
    source.actor.system.weapons.equipped = [
      smg,
      smg,
      weapon("Cyberweapon"),
      weapon("Attachment"),
      weapon("Melee", { isRanged: false }),
      weapon("Unconfigured", { dvTable: "" }),
    ];
    const rows = await getWeaponDvs(source.actor, 4);
    expect(rows.map((row) => [row.name, row.dv, row.autofire])).toEqual([
      ["SMG", "13", false],
      ["SMG", "20", true],
      ["Cyberweapon", "13", false],
      ["Attachment", "13", false],
    ]);
  });
  it("distinguishes out of range from an unavailable custom table", async () => {
    source.actor.system.weapons.equipped.push(
      weapon("Missing", { dvTable: "Absent" }),
    );
    expect(await getWeaponDvs(source.actor, 10)).toMatchObject([
      { dv: null, unavailable: false },
      { dv: null, unavailable: true },
    ]);
  });
});

describe("DV hover display lifecycle", () => {
  it("shows current combatant weapons beside the hovered target and clears on exit", async () => {
    const display = new CPRDvHoverDisplay();
    display.setHovered(target, true);
    await display.refresh();
    const text = target.addChild.mock.calls[0][0];
    expect(text.text).toBe("Pistol: 13");
    expect(text.position.set).toHaveBeenCalledWith(115, 0);
    display.setHovered(target, false);
    expect(text.destroy).toHaveBeenCalled();
  });
  it.each([
    "not-owner",
    "hidden-source",
    "hidden-target",
    "invisible-target",
    "other-scene",
    "self",
    "no-combat",
    "disabled",
    "no-canvas",
  ])("does not expose weapon data when %s", async (condition) => {
    if (condition === "not-owner") source.isOwner = false;
    if (condition === "hidden-source") source.document.hidden = true;
    if (condition === "hidden-target") target.document.hidden = true;
    if (condition === "invisible-target") target.visible = false;
    if (condition === "other-scene") source.document.parent.id = "other";
    if (condition === "self") target = source;
    if (condition === "no-combat") game.combat.started = false;
    if (condition === "disabled") game.settings.get.mockReturnValue(false);
    if (condition === "no-canvas") canvas.ready = false;
    const display = new CPRDvHoverDisplay();
    display.setHovered(target, true);
    await display.refresh();
    expect(target.addChild).not.toHaveBeenCalled();
  });
  it("replaces the display when combat advances and removes it when combat ends", async () => {
    const display = new CPRDvHoverDisplay();
    display.setHovered(target, true);
    await display.refresh();
    const oldText = target.addChild.mock.calls[0][0];
    source.actor.system.weapons.equipped = [weapon("Next weapon")];
    await display.refresh();
    expect(oldText.destroy).toHaveBeenCalled();
    expect(target.addChild.mock.calls[1][0].text).toBe("Next weapon: 13");
    game.combat.started = false;
    await display.refresh();
    expect(target.addChild.mock.calls[1][0].destroy).toHaveBeenCalled();
  });
  it.each(["exit", "scene", "turn", "permission"])(
    "discards a pending table lookup after %s changes",
    async (change) => {
      source.actor.system.weapons.equipped = [
        weapon("Custom", { dvTable: "DV Custom" }),
      ];
      let resolveIndex;
      pack.getIndex.mockReturnValue(
        new Promise((resolve) => {
          resolveIndex = resolve;
        }),
      );
      const display = new CPRDvHoverDisplay();
      display.setHovered(target, true);
      const pending = display.refresh();
      if (change === "exit") display.setHovered(target, false);
      if (change === "scene") display.reset();
      if (change === "turn") game.combat.combatant = null;
      if (change === "permission") source.isOwner = false;
      resolveIndex([{ _id: "custom", name: "DV Custom" }]);
      await pending;
      expect(target.addChild).not.toHaveBeenCalled();
    },
  );
});
