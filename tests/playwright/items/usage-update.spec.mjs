import { test, expect } from "@playwright/test";
import { gotoReadyWorld } from "../../../tools/playwright/session/world.mjs";
import { installConsoleErrorHarness } from "../../../tools/playwright/session/console-harness.mjs";
import {
  closeActiveEffectConfigViaUI,
  closeDocSheet,
  closeOwnedItemSheet,
  createActorViaUI,
  createInventoryItemViaUI,
  createItemViaUI,
  enablePlayersCreateInventory,
  expectSheetRendered,
  openOwnedItemSettings,
  reopenItemSheetViaUI,
  uniqueName,
} from "../../../tools/playwright/ui/index.mjs";

installConsoleErrorHarness();

for (const owned of [false, true]) {
  test(`always-on usage re-enables a disabled ${owned ? "owned" : "world"} item effect`, async ({
    page,
  }) => {
    await gotoReadyWorld(page);
    let actorId;
    let actorSheetId;
    let itemId;
    if (owned) {
      await enablePlayersCreateInventory(page);
      actorId = await createActorViaUI(page, {
        type: "character",
        name: uniqueName("usage-owner"),
      });
      actorSheetId = await expectSheetRendered(page, {
        collection: "actors",
        id: actorId,
      });
      const item = await createInventoryItemViaUI(page, {
        actorId,
        sheetId: actorSheetId,
        itemType: "weapon",
        itemName: uniqueName("usage-weapon"),
      });
      itemId = item.itemId;
      actorSheetId = item.sheetId;
    } else {
      itemId = await createItemViaUI(page, {
        type: "weapon",
        name: uniqueName("usage-weapon"),
      });
      await closeDocSheet(page, { collection: "items", id: itemId });
    }

    const open = async () =>
      owned
        ? (
            await openOwnedItemSettings(page, {
              actorId,
              itemId,
              sheetId: actorSheetId,
            })
          ).itemSheetId
        : reopenItemSheetViaUI(page, itemId);
    const close = async () =>
      owned
        ? closeOwnedItemSheet(page, { actorId, itemId })
        : closeDocSheet(page, { collection: "items", id: itemId });
    const state = () =>
      page.evaluate(
        ({ actorId, itemId }) => {
          const item = actorId
            ? game.actors.get(actorId).items.get(itemId)
            : game.items.get(itemId);
          return {
            usage: item.system.usage,
            disabled: item.effects.contents[0]?.disabled,
          };
        },
        { actorId, itemId },
      );
    let sheetId = await open();

    await test.step("a toggled effect can be disabled and remains disabled after reopening", async () => {
      let sheet = page.locator(`#${sheetId}`);
      await sheet.locator('a.tab-label[data-tab="item-effects"]').click();
      await sheet
        .locator('.effects-list a.effect-control[data-action="create"]')
        .click();
      const config = page.locator(".application.active-effect-config");
      await expect(config).toBeVisible();
      await closeActiveEffectConfigViaUI(page, config);
      await sheet
        .locator('select[name="system.usage"]')
        .selectOption("toggled");
      await expect.poll(state).toEqual({ usage: "toggled", disabled: false });
      await sheet
        .locator('.effects-list li.effect a[data-action="toggle"]')
        .click();
      await expect.poll(state).toEqual({ usage: "toggled", disabled: true });
      await close();
      sheetId = await open();
      sheet = page.locator(`#${sheetId}`);
      await sheet.locator('a.tab-label[data-tab="item-effects"]').click();
      await expect(
        sheet.locator(
          '.effects-list li.effect a[data-action="toggle"] i.far.fa-circle',
        ),
      ).toBeVisible();
    });

    await test.step("switching to always-on re-enables the effect on a fresh sheet", async () => {
      let sheet = page.locator(`#${sheetId}`);
      await sheet.locator('a.tab-label[data-tab="item-effects"]').click();
      await sheet.locator('select[name="system.usage"]').selectOption("always");
      await expect.poll(state).toEqual({ usage: "always", disabled: false });
      await close();
      sheetId = await open();
      sheet = page.locator(`#${sheetId}`);
      await sheet.locator('a.tab-label[data-tab="item-effects"]').click();
      await expect(sheet.locator('select[name="system.usage"]')).toHaveValue(
        "always",
      );
      await sheet
        .locator('.effects-list li.effect a[data-action="edit"]')
        .click();
      const config = page.locator(".application.active-effect-config");
      await expect(config.locator('input[name="disabled"]')).not.toBeChecked();
      await closeActiveEffectConfigViaUI(page, config);
      await close();
    });
  });
}
