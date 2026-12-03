import { test, expect } from "@playwright/test";
import { installConsoleErrorHarness } from "../../../tools/playwright/session/console-harness.mjs";
import {
  reloadReadyWorld,
  openPlayerPage,
} from "../../../tools/playwright/session/world.mjs";
import { PLAYER_NAME } from "../../../tools/playwright/config/harness-config.mjs";
import {
  createCharacterViaUI,
  installUpgradeViaUI,
  openInstallCyberwareDialog,
  confirmInstallCyberwareDialog,
} from "../actors/character-sheet-helpers.mjs";
import {
  createInventoryItemViaUI,
  closeDocSheet,
  uniqueName,
  createCanvasTokenViaUI,
  openCanvasTokenHudViaUI,
  openSidebarTab,
  enablePlayersCreateInventory,
  getPlayersCreateInventory,
  setPlayersCreateInventory,
} from "../../../tools/playwright/ui/index.mjs";

installConsoleErrorHarness();
test.use({ actionTimeout: 15000 });

let inventoryBaseline;
test.beforeEach(async ({ page }) => {
  inventoryBaseline = await getPlayersCreateInventory(page);
  await enablePlayersCreateInventory(page);
});
test.afterEach(async ({ page }) => {
  await setPlayersCreateInventory(page, inventoryBaseline);
  if (await page.evaluate(() => Boolean(game.combat?.started)))
    await endCombat(page);
});

async function endCombat(page) {
  if (await page.locator("dialog#menu[open]").isVisible())
    await page.keyboard.press("Escape");
  await page.mouse.click(100, 500);
  await openSidebarTab(page, "combat");
  await page.locator('#combat [data-action="endCombat"]').click();
  await page.locator('.application.dialog [data-action="yes"]').click();
  await page.waitForFunction(() => !game.combat?.started);
}

async function hoverToken(page, tokenId) {
  const point = await page.evaluate(
    (id) => canvas.clientCoordinatesFromCanvas(canvas.tokens.get(id).center),
    tokenId,
  );
  await page.mouse.move(100, 500);
  await page.mouse.move(point.x, point.y);
  await page.waitForFunction((id) => canvas.tokens.get(id).hover, tokenId);
}

function hoverText(page, tokenId) {
  return page.evaluate(
    (id) =>
      canvas.tokens
        .get(id)
        ?.children.find((child) => child.name === "cpr-dv-hover")?.text ?? "",
    tokenId,
  );
}

async function createCustomTable(page, name) {
  await openSidebarTab(page, "tables");
  await page.locator("#tables button.create-entry").click();
  const dialog = page
    .locator(".application.dialog")
    .filter({ has: page.locator('input[name="name"]') });
  await dialog.locator('input[name="name"]').fill(name);
  await dialog.locator('[data-action="ok"]').click();
  await page.waitForFunction((n) => game.tables.getName(n), name);
  const sheet = page.locator(".roll-table-sheet").last();
  await sheet.locator('[data-action="tab"][data-tab="results"]').click();
  await sheet.locator('[data-action="createResult"]').click();
  await page.waitForFunction(
    (n) => game.tables.getName(n).results.size === 1,
    name,
  );
  // Configure the existing result; creation itself is driven by the table UI.
  const tableId = await page.evaluate(async (n) => {
    const table = game.tables.getName(n);
    await table.results.contents[0].update({
      type: "text",
      description: "17",
      range: [0, 1],
    });
    await table.update({
      [`ownership.${game.users.getName("E2E Player").id}`]:
        CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER,
    });
    return table.id;
  }, name);
  await sheet.locator('[data-action="close"]').click();
  return tableId;
}

for (const linked of [false, true]) {
  test(`native hover DVs support ${linked ? "linked" : "unlinked"} combatants, equipment, players, and cleanup`, async ({
    page,
    browser,
    baseURL,
  }) => {
    test.setTimeout(300000);
    const customName = uniqueName("custom-hover-DV");
    const customTableId = await createCustomTable(page, customName);
    const { actorId, sheetId } = await createCharacterViaUI(page);
    const items = [
      [
        "weapon",
        "Hover SMG",
        {
          isRanged: true,
          dvTable: "DV SMG",
          equipped: "equipped",
          fireModes: { autoFire: 3, suppressiveFire: true },
        },
      ],
      [
        "weapon",
        "Exotic Blaster",
        { isRanged: true, dvTable: customName, equipped: "equipped" },
      ],
      [
        "weapon",
        "Unequipped Pistol",
        { isRanged: true, dvTable: "DV Pistol", equipped: "owned" },
      ],
      ["weapon", "Melee Weapon", { isRanged: false, equipped: "equipped" }],
      [
        "itemUpgrade",
        "Attached Launcher",
        {
          isRanged: true,
          dvTable: "DV Grenade Launcher",
          modifiers: { secondaryWeapon: { configured: true } },
        },
      ],
      [
        "cyberware",
        "Installed Cyberweapon",
        {
          isWeapon: true,
          isRanged: true,
          dvTable: "DV Pistol",
          isFoundational: true,
        },
      ],
    ];
    const ids = {};
    let currentSheet = sheetId;
    for (const [itemType, itemName, system] of items) {
      const item = await createInventoryItemViaUI(page, {
        actorId,
        sheetId: currentSheet,
        itemType,
        itemName,
        data: Object.fromEntries(
          Object.entries(system).map(([key, value]) => [
            `system.${key}`,
            value,
          ]),
        ),
      });
      ids[itemName] = item.itemId;
      currentSheet = item.sheetId;
    }
    await installUpgradeViaUI(page, {
      sheetId: currentSheet,
      actorId,
      itemId: ids["Hover SMG"],
      upgradeId: ids["Attached Launcher"],
    });
    const install = await openInstallCyberwareDialog(page, {
      sheetId: currentSheet,
      itemId: ids["Installed Cyberweapon"],
    });
    await confirmInstallCyberwareDialog(install);
    await page.waitForFunction(
      ({ actorId: id, itemId }) =>
        game.actors.get(id).items.get(itemId).system.isInstalledInActor,
      { actorId, itemId: ids["Installed Cyberweapon"] },
    );

    await page
      .locator(`#${currentSheet} [data-action="toggleControls"]`)
      .click();
    await page
      .locator("#context-menu .context-item", { hasText: "Prototype Token" })
      .click();
    await page
      .locator('.token-config input[name="actorLink"]')
      .setChecked(linked);
    await page.locator('.token-config button[type="submit"]').click();
    await closeDocSheet(page, { collection: "actors", id: actorId });
    const enemy = await createCharacterViaUI(page);
    await closeDocSheet(page, { collection: "actors", id: enemy.actorId });
    await page.evaluate(
      async ({ actorId: id, playerName }) => {
        const actor = game.actors.get(id);
        await actor.update({
          [`ownership.${game.users.getName(playerName).id}`]:
            CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER,
        });
      },
      { actorId, playerName: PLAYER_NAME },
    );
    const sceneName = uniqueName("hover-DV-scene");
    const sourceId = await createCanvasTokenViaUI(page, {
      actorId,
      name: sceneName,
    });

    await openSidebarTab(page, "scenes");
    await page
      .locator("#scenes .directory-item")
      .filter({ hasText: sceneName })
      .click({ button: "right" });
    await page
      .locator("#context-menu .context-item")
      .filter({ hasText: /^Edit$/ })
      .click();
    const sceneConfig = page.locator(".scene-config");
    await sceneConfig.locator('[data-tab="grid"]').first().click();
    await sceneConfig.locator('input[name="grid.distance"]').fill("2");
    await sceneConfig.locator('input[name="grid.units"]').fill("m");
    await sceneConfig.locator('[data-tab="visibility"]').first().click();
    await sceneConfig.locator('input[name="tokenVision"]').uncheck();
    await sceneConfig.locator('button[type="submit"]').click();
    await expect(sceneConfig).toHaveCount(0);
    await reloadReadyWorld(page);
    await page.waitForFunction(() => canvas.ready);

    const point = await page.evaluate((id) => {
      const token = canvas.tokens.get(id);
      return canvas.clientCoordinatesFromCanvas({
        x: token.center.x + 2 * canvas.grid.size,
        y: token.center.y,
      });
    }, sourceId);
    await openSidebarTab(page, "actors");
    await page
      .locator(`#actors [data-entry-id="${enemy.actorId}"]`)
      .dragTo(page.locator("#board"), { targetPosition: point });
    await page.waitForFunction(
      (id) => canvas.tokens.placeables.some((token) => token.actor?.id === id),
      enemy.actorId,
    );
    const targetId = await page.evaluate(
      (id) =>
        canvas.tokens.placeables.find((token) => token.actor?.id === id).id,
      enemy.actorId,
    );
    expect(
      await page.evaluate(
        (id) => canvas.tokens.get(id).document.actorLink,
        sourceId,
      ),
    ).toBe(linked);
    expect(
      await page.evaluate(
        () => game.modules.filter((module) => module.active).length,
      ),
    ).toBe(0);

    for (const tokenId of [sourceId, targetId]) {
      await openCanvasTokenHudViaUI(page, tokenId);
      await page.locator('#token-hud [data-action="combat"]').click();
      await page.mouse.click(100, 500);
    }
    // Deterministic initiative setup; combatants are created through the HUD.
    await page.evaluate(async (id) => {
      for (const combatant of game.combat.combatants)
        await combatant.update({
          initiative: combatant.tokenId === id ? 20 : 10,
        });
    }, sourceId);
    await openSidebarTab(page, "combat");
    await page.locator('#combat [data-action="startCombat"]').click();
    await page.waitForFunction(
      (id) => game.combat?.started && game.combat.combatant.tokenId === id,
      sourceId,
    );

    const { context, page: player } = await openPlayerPage(browser, baseURL);
    try {
      await player.evaluate(() => game.settings.set("core", "noCanvas", false));
      await reloadReadyWorld(player);
      await player.waitForFunction(
        (id) => canvas.ready && canvas.tokens.get(id)?.visible,
        targetId,
      );
      for (const viewer of [page, player]) {
        await hoverToken(viewer, targetId);
        await expect
          .poll(() => hoverText(viewer, targetId))
          .toContain("Hover SMG: 15");
        const text = await hoverText(viewer, targetId);
        expect(text).toContain("Hover SMG (Autofire): 20");
        expect(text).toContain("Attached Launcher: 16");
        expect(text).toContain("Installed Cyberweapon: 13");
        expect(text).toContain("Exotic Blaster: Out of range");
        expect(text).not.toContain("Unequipped Pistol");
        expect(text).not.toContain("Melee Weapon");
      }
      await page.screenshot({
        path: `.playwright/dv-hover-${linked ? "linked" : "unlinked"}.png`,
      });

      await test.step("editing a custom table refreshes the hovered display", async () => {
        await page.evaluate(
          (id) =>
            game.tables
              .get(id)
              .results.contents[0].update({ range: [0, 1000] }),
          customTableId,
        );
        await expect
          .poll(() => hoverText(player, targetId))
          .toContain("Exotic Blaster: 17");
      });
      await test.step("a hidden target clears player information", async () => {
        await openCanvasTokenHudViaUI(page, targetId);
        await page.locator('#token-hud [data-action="visibility"]').click();
        await expect.poll(() => hoverText(player, targetId)).toBe("");
        await page.locator('#token-hud [data-action="visibility"]').click();
        await page.mouse.click(100, 500);
        await hoverToken(player, targetId);
        await expect
          .poll(() => hoverText(player, targetId))
          .toContain("Hover SMG: 15");
      });
      await test.step("turn changes clear and restore DVs without another hover", async () => {
        await openSidebarTab(page, "combat");
        await page.locator('#combat [data-action="nextTurn"]').click();
        await expect.poll(() => hoverText(player, targetId)).toBe("");
        await page.locator('#combat [data-action="nextTurn"]').click();
        await expect
          .poll(() => hoverText(player, targetId))
          .toContain("Hover SMG: 15");
      });
      await test.step("the client setting and permission changes remove the overlay", async () => {
        await player.evaluate(() =>
          game.settings.set(game.system.id, "dvHoverDisplay", false),
        );
        await expect.poll(() => hoverText(player, targetId)).toBe("");
        await player.evaluate(() =>
          game.settings.set(game.system.id, "dvHoverDisplay", true),
        );
        await expect
          .poll(() => hoverText(player, targetId))
          .toContain("Hover SMG: 15");
        await page.evaluate(
          async ({ id, playerName }) => {
            const actor = canvas.tokens.get(id).actor;
            await actor.update({
              [`ownership.${game.users.getName(playerName).id}`]:
                CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE,
            });
          },
          { id: sourceId, playerName: PLAYER_NAME },
        );
        await expect.poll(() => hoverText(player, targetId)).toBe("");
      });
      await test.step("leaving the token removes GM text", async () => {
        await hoverToken(page, targetId);
        await expect
          .poll(() => hoverText(page, targetId))
          .toContain("Hover SMG: 15");
        await page.mouse.move(100, 500);
        await expect.poll(() => hoverText(page, targetId)).toBe("");
      });
    } finally {
      await context.close();
      await endCombat(page);
      await expect.poll(() => hoverText(page, targetId)).toBe("");
    }
  });
}
