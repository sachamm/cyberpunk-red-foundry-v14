import { describe, expect, it } from "vitest";
import {
  getBundledDlcPackNames,
  relinkBundledDlcContent,
} from "../../src/modules/system/migrate/bundled-dlc-links.js";

const packs = ["dlc_weapons", "black-chrome_weapons", "elflines_gear"];
const oldImage = "modules/cyberpunk-red-dlc/icons/dlc/status/sixgun.svg";
const newImage = "systems/cyberpunk-red-core/dlc/icons/dlc/status/sixgun.svg";

describe("existing bundled DLC references", () => {
  it("accepts Foundry v14's iterator of pack metadata", () => {
    const entries = new Set([
      { name: "dlc_weapons", path: "dlc/packs/dlc/weapons" },
    ]);
    expect(getBundledDlcPackNames(entries.values())).toEqual(["dlc_weapons"]);
  });
  it("recognizes only packs supplied by the enabled system bundle", () => {
    expect(
      getBundledDlcPackNames([
        { name: "core_weapons", path: "packs/core/weapons" },
        { name: "dlc_weapons", path: "dlc/packs/dlc/weapons" },
        {
          name: "dlc_hardened-enemies",
          path: "systems/cyberpunk-red-core/dlc/legacy/packs/hardened-enemies",
        },
      ]),
    ).toEqual(["dlc_weapons", "dlc_hardened-enemies"]);
  });

  it.each([
    [
      "Compendium.cyberpunk-red-dlc.dlc_weapons.Item.ABC",
      "Compendium.cyberpunk-red-core.dlc_weapons.Item.ABC",
    ],
    [
      "Compendium.cyberpunk-red-dlc.dlc_weapons.ABC",
      "Compendium.cyberpunk-red-core.dlc_weapons.ABC",
    ],
    [
      "@UUID[Compendium.cyberpunk-red-dlc.black-chrome_weapons.Item.ABC]{Custom label}",
      "@UUID[Compendium.cyberpunk-red-core.black-chrome_weapons.Item.ABC]{Custom label}",
    ],
    [
      'game.packs.get("cyberpunk-red-dlc.elflines_gear")',
      'game.packs.get("cyberpunk-red-core.elflines_gear")',
    ],
    [oldImage, newImage],
    [`<img src="/${oldImage}">`, `<img src="/${newImage}">`],
    [
      "cyberpunk-red-dlc.dlc_weapons-extra",
      "cyberpunk-red-dlc.dlc_weapons-extra",
    ],
    [
      "cyberpunk-red-dlc.dlc_weapons_custom",
      "cyberpunk-red-dlc.dlc_weapons_custom",
    ],
    [
      "Compendium.cyberpunk-red-dlc.custom_pack.Item.ABC",
      "Compendium.cyberpunk-red-dlc.custom_pack.Item.ABC",
    ],
  ])(
    "maps a known reference without changing labels or IDs: %s",
    (before, after) => {
      const data = { value: before };
      expect(relinkBundledDlcContent(data, packs)).toBe(before !== after);
      expect(data.value).toBe(after);
    },
  );

  it("preserves customized world documents and nested installed equipment in place", () => {
    const data = {
      _id: "existing-actor",
      name: "My customized character",
      system: { stats: { move: { value: 7 } } },
      items: [
        {
          _id: "existing-item",
          name: "Custom gun",
          img: oldImage,
          system: {
            damage: "9d6",
            attackmod: 4,
            installedItems: { list: ["child"] },
          },
          flags: {
            "cyberpunk-red-core": {
              cprInstallTree: [
                { _id: "child", img: oldImage, system: { amount: 17 } },
              ],
            },
          },
        },
      ],
      effects: [{ _id: "existing-effect", img: oldImage }],
      flags: { world: { notes: "Keep my campaign notes" } },
    };
    const expected = JSON.parse(
      JSON.stringify(data).replaceAll(oldImage, newImage),
    );
    expect(relinkBundledDlcContent(data, packs)).toBe(true);
    expect(data).toEqual(expected);
    expect(relinkBundledDlcContent(data, packs)).toBe(false);
  });

  it("leaves worlds unchanged when the DLC bundle is not included", () => {
    const data = {
      img: oldImage,
      uuid: "Compendium.cyberpunk-red-dlc.dlc_weapons.Item.ABC",
    };
    const before = structuredClone(data);
    expect(relinkBundledDlcContent(data, [])).toBe(false);
    expect(data).toEqual(before);
  });
});
