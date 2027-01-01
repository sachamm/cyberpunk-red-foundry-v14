import { test, expect } from "@playwright/test";
import { gotoReadyWorld } from "../../../tools/playwright/session/world.mjs";
import {
  createCompendiumItem,
  createItemCompendium,
  uniqueName,
  openItemBrowser,
  browserRowByName,
  waitForBrowserResultsSettled,
} from "../../../tools/playwright/ui/index.mjs";

// Open the Configure Settings dialog and select a registered system menu.
async function openSystemSettingsMenu(page, key) {
  await page
    .locator('#sidebar button[data-action="tab"][data-tab="settings"]')
    .click();

  await page.getByRole("button", { name: "Configure Settings" }).click();

  const config = page.locator("#settings-config");
  await expect(config).toBeVisible();

  await config.locator('button.plain[data-tab="system"]').click();
  await config.locator(`button[data-key="${key}"]`).click();
}

async function openBrowserCompendiaSettings(page, browser) {
  await browser.locator('[data-action="openCompendiaSettings"]').click();

  const settings = page.locator("#cpr-browser-compendia");
  await expect(settings).toBeVisible();

  return settings;
}

async function saveBrowserCompendiaSettings(settings, browser) {
  await settings.locator('button[type="submit"]').click();
  await expect(settings).toBeHidden();

  await waitForBrowserResultsSettled(browser);
}

async function expectBrowserContains(page, browser, names) {
  for (const name of names) {
    await expect(browserRowByName(page, browser, name)).toHaveCount(1);
  }
}

async function expectBrowserExcludes(page, browser, names) {
  for (const name of names) {
    await expect(browserRowByName(page, browser, name)).toHaveCount(0);
  }
}

test.beforeEach(async ({ page }) => {
  await gotoReadyWorld(page);
});

test.describe("Browser Compendia settings", () => {
  test("discovers sourcebooks from active packs", async ({ page: game }) => {
    const packName = uniqueName("sourcebook-test-pack");
    const sourcebookA = uniqueName("sourcebook-a");
    const sourcebookB = uniqueName("sourcebook-b");

    const pack = await createItemCompendium(game, packName);

    await createCompendiumItem(game, {
      packId: pack.id,
      name: uniqueName("sourcebook-item-a"),
      fields: {
        "system.sources": [{ book: sourcebookA }],
      },
    });

    await createCompendiumItem(game, {
      packId: pack.id,
      name: uniqueName("sourcebook-item-b"),
      fields: {
        "system.sources": [{ book: sourcebookB }],
      },
    });

    await openSystemSettingsMenu(
      game,
      "cyberpunk-red-core.browserCompendiaMenu",
    );

    const settings = game.locator("#cpr-browser-compendia");
    await expect(settings).toBeVisible();

    const packsTab = settings.locator('a[data-tab="packs"]');
    const sourcesTab = settings.locator('a[data-tab="sources"]');

    const packCheckbox = settings.locator(`input[data-pack-id="${pack.id}"]`);

    await test.step("Sourcebooks from active packs are discovered", async () => {
      await expect(packCheckbox).toBeChecked();

      await sourcesTab.click();

      const sourcebooks = settings.locator(
        ".cpr-browser-compendia-sourcebooks",
      );

      const sourceACheckbox = sourcebooks.locator(
        `input[data-sourcebook="${sourcebookA}"]`,
      );

      const sourceBCheckbox = sourcebooks.locator(
        `input[data-sourcebook="${sourcebookB}"]`,
      );

      await expect(sourceACheckbox).toBeVisible();
      await expect(sourceBCheckbox).toBeVisible();

      await expect(sourceACheckbox).toBeChecked();
      await expect(sourceBCheckbox).toBeChecked();
    });

    await test.step("Disabling a pack removes its sourcebooks", async () => {
      await packsTab.click();
      await packCheckbox.uncheck();

      await sourcesTab.click();

      const sourcebooks = settings.locator(
        ".cpr-browser-compendia-sourcebooks",
      );

      await expect(
        sourcebooks.locator(`input[data-sourcebook="${sourcebookA}"]`),
      ).toHaveCount(0);

      await expect(
        sourcebooks.locator(`input[data-sourcebook="${sourcebookB}"]`),
      ).toHaveCount(0);
    });

    await test.step("Re-enabling a pack restores its sourcebooks", async () => {
      await packsTab.click();

      const group = settings.locator(
        `.cpr-browser-compendia-group-block:has(input[data-pack-id="${pack.id}"])`,
      );

      await expect(group).toHaveCount(1);

      const groupToggle = group.locator(".cpr-browser-compendia-group-toggle");

      await expect(group).toHaveClass(/cpr-browser-compendia-collapsed/);

      await groupToggle.check();

      await expect(packCheckbox).toBeChecked();
      await expect(group).not.toHaveClass(/cpr-browser-compendia-collapsed/);

      await sourcesTab.click();

      const sourcebooks = settings.locator(
        ".cpr-browser-compendia-sourcebooks",
      );

      await expect(
        sourcebooks.locator(`input[data-sourcebook="${sourcebookA}"]`),
      ).toBeVisible();

      await expect(
        sourcebooks.locator(`input[data-sourcebook="${sourcebookB}"]`),
      ).toBeVisible();
    });
  });

  test("applies pack and sourcebook selections to browser results", async ({
    page: game,
  }) => {
    const packA = await createItemCompendium(
      game,
      uniqueName("browser-pack-a"),
    );

    const packB = await createItemCompendium(
      game,
      uniqueName("browser-pack-b"),
    );

    const sourcebookA = uniqueName("browser-source-a");
    const sourcebookB = uniqueName("browser-source-b");

    const itemA = uniqueName("browser-item-a");
    const itemB = uniqueName("browser-item-b");
    const itemAB = uniqueName("browser-item-ab");
    const itemC = uniqueName("browser-item-c");

    await createCompendiumItem(game, {
      packId: packA.id,
      name: itemA,
      fields: {
        "system.sources": [{ book: sourcebookA }],
      },
    });

    await createCompendiumItem(game, {
      packId: packA.id,
      name: itemB,
      fields: {
        "system.sources": [{ book: sourcebookB }],
      },
    });

    await createCompendiumItem(game, {
      packId: packA.id,
      name: itemAB,
      fields: {
        "system.sources": [{ book: sourcebookA }, { book: sourcebookB }],
      },
    });

    await createCompendiumItem(game, {
      packId: packB.id,
      name: itemC,
      fields: {
        "system.sources": [{ book: sourcebookA }],
      },
    });

    const allItems = [itemA, itemB, itemAB, itemC];

    const browser = await openItemBrowser(game);

    await test.step("All enabled pack items initially appear", async () => {
      await expectBrowserContains(game, browser, allItems);
    });

    await test.step("Disabling a pack removes all of its items", async () => {
      const settings = await openBrowserCompendiaSettings(game, browser);

      await settings.locator('a[data-tab="packs"]').click();

      await settings.locator(`input[data-pack-id="${packA.id}"]`).uncheck();

      await saveBrowserCompendiaSettings(settings, browser);

      await expectBrowserExcludes(game, browser, [itemA, itemB, itemAB]);

      await expectBrowserContains(game, browser, [itemC]);
    });

    await test.step("Re-enabling a pack restores its items", async () => {
      const settings = await openBrowserCompendiaSettings(game, browser);

      await settings.locator('a[data-tab="packs"]').click();

      await settings.locator(`input[data-pack-id="${packA.id}"]`).check();

      await saveBrowserCompendiaSettings(settings, browser);

      await expectBrowserContains(game, browser, allItems);
    });

    await test.step("Disabling a sourcebook removes exclusively sourced items", async () => {
      const settings = await openBrowserCompendiaSettings(game, browser);

      await settings.locator('a[data-tab="sources"]').click();

      await settings
        .locator(`input[data-sourcebook="${sourcebookA}"]`)
        .uncheck();

      await saveBrowserCompendiaSettings(settings, browser);

      await expectBrowserExcludes(game, browser, [itemA, itemC]);

      // Item B and Item AB still have an enabled sourcebook.
      await expectBrowserContains(game, browser, [itemB, itemAB]);
    });

    await test.step("Disabling every sourcebook removes all sourced items", async () => {
      const settings = await openBrowserCompendiaSettings(game, browser);

      await settings.locator('a[data-tab="sources"]').click();

      await settings
        .locator(`input[data-sourcebook="${sourcebookB}"]`)
        .uncheck();

      await saveBrowserCompendiaSettings(settings, browser);

      await expectBrowserExcludes(game, browser, allItems);
    });

    await test.step("Re-enabling one sourcebook restores eligible items", async () => {
      const settings = await openBrowserCompendiaSettings(game, browser);

      await settings.locator('a[data-tab="sources"]').click();

      await settings.locator(`input[data-sourcebook="${sourcebookA}"]`).check();

      await saveBrowserCompendiaSettings(settings, browser);

      await expectBrowserContains(game, browser, [itemA, itemAB, itemC]);

      await expectBrowserExcludes(game, browser, [itemB]);
    });
  });
});
