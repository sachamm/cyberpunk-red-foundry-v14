import { test, expect } from "@playwright/test";
import { gotoReadyWorld } from "../../../tools/playwright/session/world.mjs";
import {
  closeDocSheet,
  createItemViaUI,
  expectSheetRendered,
  openCompendiumPack,
  openItemSettings,
  reopenItemSheetViaUI,
  setItemField,
  setItemSelected,
  toggleItemCheckbox,
  uniqueName,
} from "../../../tools/playwright/ui/index.mjs";

async function createWeaponSheet(page, prefix) {
  const name = uniqueName(prefix);
  const itemId = await createItemViaUI(page, { type: "weapon", name });
  const sheetId = await expectSheetRendered(page, {
    collection: "items",
    id: itemId,
  });
  return { itemId, sheetId, name };
}

test.beforeEach(async ({ page }) => {
  await gotoReadyWorld(page);
});

test.describe("Weapon item sheet", () => {
  test("keeps custom range tables on attackable items and allows N/A", async ({
    page: game,
  }) => {
    const previousPack = await game.evaluate(() =>
      game.settings.get(game.system.id, "dvRollTableCompendium"),
    );
    const packId = await game.evaluate(async (name) => {
      const pack =
        await foundry.documents.collections.CompendiumCollection.createCompendium(
          {
            name,
            label: "Custom range table test",
            type: "RollTable",
            package: game.world.id,
          },
        );
      await pack.configure({ locked: false });
      return pack.collection;
    }, `range-table-${Date.now()}`);

    try {
      const pack = await openCompendiumPack(game, packId);
      await pack.locator("button.create-entry").click();
      const create = game
        .locator(".application.dialog")
        .filter({ has: game.locator('input[name="name"]') });
      await create.locator('input[name="name"]').fill("Number");
      await create.locator('button[data-action="ok"]').click();
      await expect(create).toHaveCount(0);
      const tableSheet = game.locator(".application.roll-table-sheet");
      await expect(tableSheet).toBeVisible();
      await tableSheet.locator('[data-action="close"]').click();
      await pack.locator('[data-action="close"]').click();
      await game.evaluate(
        (id) => game.settings.set(game.system.id, "dvRollTableCompendium", id),
        packId,
      );

      for (const type of ["weapon", "cyberware", "itemUpgrade"]) {
        await test.step(`custom range table on ${type}`, async () => {
          const itemId = await createItemViaUI(game, {
            type,
            name: uniqueName(`${type}-custom-range`),
          });
          let sheetId = await expectSheetRendered(game, {
            collection: "items",
            id: itemId,
          });
          if (type !== "weapon") {
            await toggleItemCheckbox(game, {
              sheetId,
              itemId,
              target:
                type === "cyberware"
                  ? "system.isWeapon"
                  : "system.modifiers.secondaryWeapon.configured",
              expected: true,
            });
          }
          await toggleItemCheckbox(game, {
            sheetId,
            itemId,
            target: "system.isRanged",
            expected: true,
          });
          await setItemSelected(game, {
            sheetId,
            itemId,
            name: "system.dvTable",
            value: "Number",
          });
          await closeDocSheet(game, { collection: "items", id: itemId });
          sheetId = await reopenItemSheetViaUI(game, itemId);
          let settings = await openItemSettings(game, sheetId);
          await expect(
            settings.locator('select[name="system.dvTable"]'),
          ).toHaveValue("Number");
          await setItemField(game, {
            sheetId,
            itemId,
            name: "system.price.market",
            path: "system.price.market",
            value: 110,
          });
          await closeDocSheet(game, { collection: "items", id: itemId });
          sheetId = await reopenItemSheetViaUI(game, itemId);
          settings = await openItemSettings(game, sheetId);
          await expect(
            settings.locator('select[name="system.dvTable"]'),
          ).toHaveValue("Number");
          await setItemSelected(game, {
            sheetId,
            itemId,
            name: "system.dvTable",
            value: "",
          });
          await closeDocSheet(game, { collection: "items", id: itemId });
          sheetId = await reopenItemSheetViaUI(game, itemId);
          settings = await openItemSettings(game, sheetId);
          await expect(
            settings.locator('select[name="system.dvTable"]'),
          ).toHaveValue("");
          await expect(
            settings.locator('select[name="system.dvTable"] option:checked'),
          ).toHaveText("N/A");
          await closeDocSheet(game, { collection: "items", id: itemId });
        });
      }
    } finally {
      await game.evaluate(
        async ({ previousPack, packId }) => {
          await game.settings.set(
            game.system.id,
            "dvRollTableCompendium",
            previousPack,
          );
          await game.packs.get(packId)?.deleteCompendium();
        },
        { previousPack, packId },
      );
    }
  });

  test("persists range table selections on new and imported weapons", async ({
    page: game,
  }) => {
    const created = await createWeaponSheet(game, "weapon-range-table");
    await toggleItemCheckbox(game, {
      ...created,
      target: "system.isRanged",
      expected: true,
    });
    await closeDocSheet(game, { collection: "items", id: created.itemId });
    const originalIds = await game.evaluate(() =>
      game.items.map((item) => item.id),
    );

    const pack = await openCompendiumPack(
      game,
      "cyberpunk-red-core.core_weapons",
    );
    const entry = pack.locator(
      '.directory-item[data-entry-id="Y433cjlB1uVHPysk"]',
    );
    await entry.click({ button: "right" });
    await game
      .locator("#context-menu .context-item", { hasText: "Import Entry" })
      .click();
    await expect
      .poll(() =>
        game.evaluate(
          (ids) =>
            game.items.some(
              (item) => !ids.includes(item.id) && item.name === "Heavy Pistol",
            ),
          originalIds,
        ),
      )
      .toBe(true);
    const importedId = await game.evaluate(
      (ids) =>
        game.items.find(
          (item) => !ids.includes(item.id) && item.name === "Heavy Pistol",
        )?.id,
      originalIds,
    );
    expect(importedId).toBeTruthy();
    const importedSheetId = await expectSheetRendered(game, {
      collection: "items",
      id: importedId,
    });
    await pack.locator('[data-action="close"]').click();
    await closeDocSheet(game, { collection: "items", id: importedId });

    for (const weapon of [
      { ...created, table: "DV Pistol" },
      {
        itemId: importedId,
        sheetId: importedSheetId,
        table: "DV Assault Rifle",
      },
    ]) {
      await test.step(`save and reopen ${weapon.table}`, async () => {
        const sheetId = await reopenItemSheetViaUI(game, weapon.itemId);
        const settings = await openItemSettings(game, sheetId);
        await settings
          .locator('select[name="system.dvTable"]')
          .selectOption(weapon.table);
        await expect
          .poll(() =>
            game.evaluate(
              (id) => game.items.get(id)._source.system.dvTable,
              weapon.itemId,
            ),
          )
          .toBe(weapon.table);
        await closeDocSheet(game, {
          collection: "items",
          id: weapon.itemId,
        });
        const reopenedId = await reopenItemSheetViaUI(game, weapon.itemId);
        const reopened = await openItemSettings(game, reopenedId);
        await expect(
          reopened.locator('select[name="system.dvTable"]'),
        ).toHaveValue(weapon.table);
        await setItemField(game, {
          sheetId: reopenedId,
          itemId: weapon.itemId,
          name: "system.price.market",
          path: "system.price.market",
          value: 105,
        });
        await closeDocSheet(game, {
          collection: "items",
          id: weapon.itemId,
        });
        const finalId = await reopenItemSheetViaUI(game, weapon.itemId);
        const finalSheet = await openItemSettings(game, finalId);
        await expect(
          finalSheet.locator('select[name="system.dvTable"]'),
        ).toHaveValue(weapon.table);
        await expect(
          finalSheet.locator('input[name="system.price.market"]'),
        ).toHaveValue("105");
        await closeDocSheet(game, {
          collection: "items",
          id: weapon.itemId,
        });
      });
    }
  });

  test("edits quality, attack, armor, and upgrade-slot settings", async ({
    page: game,
  }) => {
    const { itemId, sheetId } = await createWeaponSheet(
      game,
      "weapon-settings",
    );
    const sheet = game.locator(`#${sheetId}`);

    for (const tab of ["item-description", "item-settings", "item-effects"]) {
      await expect(
        sheet.locator(`.navtabs-item [data-tab="${tab}"]`),
      ).toBeVisible();
    }

    const renamed = uniqueName("poor-heavy-pistol");
    for (const field of [
      { name: "name", path: "name", value: renamed },
      { name: "system.brand", path: "system.brand", value: "Budget Arms" },
      { name: "system.price.market", path: "system.price.market", value: 100 },
      { name: "system.rof", path: "system.rof", value: 2 },
      { name: "system.attackmod", path: "system.attackmod", value: 3 },
      { name: "system.handsReq", path: "system.handsReq", value: 2 },
      { name: "system.damage", path: "system.damage", value: "3d6" },
      {
        name: "system.damageCrit.threshold",
        path: "system.damageCrit.threshold",
        value: 5,
      },
      {
        name: "system.damageCrit.count",
        path: "system.damageCrit.count",
        value: 3,
      },
      {
        name: "system.damageCrit.bonus",
        path: "system.damageCrit.bonus",
        value: 8,
      },
      {
        name: "system.installedItems.slots",
        path: "system.installedItems.slots",
        value: 2,
      },
    ]) {
      await setItemField(game, { sheetId, itemId, ...field });
    }

    await setItemSelected(game, {
      sheetId,
      itemId,
      name: "system.quality",
      value: "poor",
    });
    await setItemSelected(game, {
      sheetId,
      itemId,
      name: "system.critFailEffect",
      value: "destroyed",
    });
    await setItemSelected(game, {
      sheetId,
      itemId,
      name: "system.weaponType",
      value: "heavyPistol",
    });
    await toggleItemCheckbox(game, {
      sheetId,
      itemId,
      target: "system.canIgnoreArmor",
      expected: true,
    });
    await setItemField(game, {
      sheetId,
      itemId,
      name: "system.ignoreArmorPercent",
      path: "system.ignoreArmorPercent",
      value: 50,
    });
    await setItemField(game, {
      sheetId,
      itemId,
      name: "system.ignoreBelowSP",
      path: "system.ignoreBelowSP",
      value: 11,
    });

    await expect(sheet.locator(".item-header-name-text")).toHaveText(renamed);
    await expect(sheet.locator(".item-header-breadcrumb")).toContainText(
      "Poor",
    );
    await expect(sheet.locator(".item-header-breadcrumb")).toContainText(
      "Heavy Pistol",
    );
    await expect(sheet.locator(".item-header-breadcrumb")).toContainText(
      "Budget Arms",
    );
    await expect(sheet.locator(".item-header-chips")).toContainText(
      "Damage 3d6",
    );
    await expect(sheet.locator(".item-header-chips")).toContainText("ROF 2");

    await closeDocSheet(game, { collection: "items", id: itemId });
    const reopenedId = await reopenItemSheetViaUI(game, itemId);
    const reopened = await openItemSettings(game, reopenedId);
    await expect(reopened.locator('select[name="system.quality"]')).toHaveValue(
      "poor",
    );
    await expect(
      reopened.locator('select[name="system.critFailEffect"]'),
    ).toHaveValue("destroyed");
    await expect(
      reopened.locator('input[name="system.ignoreArmorPercent"]'),
    ).toHaveValue("50");
    await expect(
      reopened.locator('input[name="system.ignoreBelowSP"]'),
    ).toHaveValue("11");
    await expect(
      reopened.locator('input[name="system.installedItems.slots"]'),
    ).toHaveValue("2");
    await closeDocSheet(game, { collection: "items", id: itemId });
  });

  test("reveals ranged controls and persists compatible ammunition", async ({
    page: game,
  }) => {
    const { itemId, sheetId } = await createWeaponSheet(game, "ranged-weapon");
    let sheet = await openItemSettings(game, sheetId);

    await expect(sheet.locator('select[name="system.dvTable"]')).toHaveCount(0);
    await expect(
      sheet.locator('input[name="system.magazine.max"]'),
    ).toHaveCount(0);

    await toggleItemCheckbox(game, {
      sheetId,
      itemId,
      target: "system.isRanged",
      expected: true,
    });
    await setItemField(game, {
      sheetId,
      itemId,
      name: "system.fireModes.autoFire",
      path: "system.fireModes.autoFire",
      value: 3,
    });
    await setItemField(game, {
      sheetId,
      itemId,
      name: "system.magazine.max",
      path: "system.magazine.max",
      value: 30,
    });
    await toggleItemCheckbox(game, {
      sheetId,
      itemId,
      target: "system.fireModes.suppressiveFire",
      expected: true,
    });

    sheet = await openItemSettings(game, sheetId);
    await expect(sheet.locator('select[name="system.dvTable"]')).toBeVisible();
    await sheet.locator(".select-compatible-ammo").click();
    const dialog = game
      .locator(".application")
      .filter({ has: game.locator('input[name="selectedAmmo"]') });
    await expect(dialog).toBeVisible();
    await dialog
      .locator('input[name="selectedAmmo"][value="heavyPistol"]')
      .check();
    await dialog.locator('input[name="selectedAmmo"][value="rifle"]').check();
    await dialog
      .locator('button.cpr-dialog-button[data-action="confirm"]')
      .click();
    await game.waitForFunction(
      (id) => {
        const varieties = game.items.get(id).system.ammoVariety;
        return varieties.includes("heavyPistol") && varieties.includes("rifle");
      },
      itemId,
      { timeout: 10000 },
    );

    await expect(sheet.locator(".compatible-ammo")).toContainText(
      "Heavy Pistol Ammo",
    );
    await expect(sheet.locator(".compatible-ammo")).toContainText("Rifle Ammo");
    await expect(sheet.locator(".item-header-chips")).toContainText(
      "Autofire (3)",
    );
    await expect(sheet.locator(".item-header-chips")).toContainText(
      "Suppressive Fire",
    );

    await closeDocSheet(game, { collection: "items", id: itemId });
    const reopenedId = await reopenItemSheetViaUI(game, itemId);
    const reopened = await openItemSettings(game, reopenedId);
    await expect(
      reopened.locator('input[name="system.fireModes.autoFire"]'),
    ).toHaveValue("3");
    await expect(
      reopened.locator('input[name="system.magazine.max"]'),
    ).toHaveValue("30");
    await expect(reopened.locator(".compatible-ammo")).toContainText(
      "Heavy Pistol Ammo",
    );
    await expect(reopened.locator(".compatible-ammo")).toContainText(
      "Rifle Ammo",
    );
    await closeDocSheet(game, { collection: "items", id: itemId });
  });

  test("adds ammo as an allowed installable type when Ranged is ticked", async ({
    page: game,
  }) => {
    const { itemId, sheetId } = await createWeaponSheet(game, "ranged-ammo");

    // A fresh weapon is melee and only allows item upgrades.
    const initialState = await game.evaluate((id) => {
      const item = game.items.get(id);
      return {
        isRanged: item.system.isRanged,
        allowedTypes: item.system.installedItems.allowedTypes,
      };
    }, itemId);
    expect(initialState.isRanged).toBe(false);
    expect(initialState.allowedTypes).not.toContain("ammo");

    await toggleItemCheckbox(game, {
      sheetId,
      itemId,
      target: "system.isRanged",
      expected: true,
    });

    // Ticking Ranged adds ammo to the allowed installable types without
    // loading any ammo into the weapon.
    await game.waitForFunction(
      (id) => {
        const item = game.items.get(id);
        const installed = item.system.installedItems;
        return (
          installed.allowed === true &&
          installed.allowedTypes.includes("ammo") &&
          installed.list.length === 0 &&
          item.system.magazine.value === 0
        );
      },
      itemId,
      { timeout: 10000 },
    );

    await closeDocSheet(game, { collection: "items", id: itemId });
  });

  test("keeps ammo as an allowed installable type when Ranged is unticked", async ({
    page: game,
  }) => {
    const { itemId, sheetId } = await createWeaponSheet(
      game,
      "ranged-ammo-reverse",
    );

    await toggleItemCheckbox(game, {
      sheetId,
      itemId,
      target: "system.isRanged",
      expected: true,
    });
    await game.waitForFunction(
      (id) =>
        game.items.get(id).system.installedItems.allowedTypes.includes("ammo"),
      itemId,
      { timeout: 10000 },
    );

    // Unticking Ranged does not remove ammo; the behavior is one-way.
    await toggleItemCheckbox(game, {
      sheetId,
      itemId,
      target: "system.isRanged",
      expected: false,
    });
    await game.waitForFunction(
      (id) => {
        const item = game.items.get(id);
        return (
          item.system.isRanged === false &&
          item.system.installedItems.allowed === true &&
          item.system.installedItems.allowedTypes.includes("ammo")
        );
      },
      itemId,
      { timeout: 10000 },
    );

    await closeDocSheet(game, { collection: "items", id: itemId });
  });

  test("switches between automatic and manual unarmed damage", async ({
    page: game,
  }) => {
    const { itemId, sheetId } = await createWeaponSheet(game, "unarmed-weapon");
    await setItemSelected(game, {
      sheetId,
      itemId,
      name: "system.weaponType",
      value: "unarmed",
    });

    let sheet = await openItemSettings(game, sheetId);
    await expect(sheet.locator('input[name="system.damage"]')).toHaveCount(0);
    await expect(sheet).toContainText("Auto-calculated based on BODY");

    await toggleItemCheckbox(game, {
      sheetId,
      itemId,
      target: "system.unarmedAutomaticCalculation",
      expected: false,
    });
    await setItemField(game, {
      sheetId,
      itemId,
      name: "system.damage",
      path: "system.damage",
      value: "2d6",
    });

    await closeDocSheet(game, { collection: "items", id: itemId });
    const reopenedId = await reopenItemSheetViaUI(game, itemId);
    sheet = await openItemSettings(game, reopenedId);
    await expect(sheet.locator('input[name="system.damage"]')).toHaveValue(
      "2d6",
    );
    await closeDocSheet(game, { collection: "items", id: itemId });
  });
});
