import { test, expect } from "@playwright/test";
import {
  gotoReadyWorld,
  reloadReadyWorld,
} from "../../../tools/playwright/session/world.mjs";
import {
  createActorViaUI,
  closeDocSheet,
  openSidebarTab,
} from "../../../tools/playwright/ui/index.mjs";

test("migration 52 persists proven owned identities while preserving ambiguous records and IDs", async ({
  page,
}) => {
  test.setTimeout(240000);
  await gotoReadyWorld(page);
  const actorId = await createActorViaUI(page, {
    type: "character",
    name: `Legacy identity ${Date.now()}`,
  });
  await closeDocSheet(page, { collection: "actors", id: actorId });
  // Construct an explicit old-data fixture, then import it through Foundry's UI.
  // The existing actor is a disposable native document, never a campaign export.
  const fixture = await page.evaluate((id) => {
    const data = game.actors.get(id).toObject();
    data.flags ??= {};
    data.flags[game.system.id] ??= {};
    data.flags[game.system.id]._migration = { current: 51 };
    for (const item of data.items) {
      item.flags ??= {};
      item.flags[game.system.id] ??= {};
      item.flags[game.system.id]._migration = { current: 51 };
      delete item.flags[game.system.id].coreSkillId;
      delete item._stats?.compendiumSource;
      if (item.flags.core) delete item.flags.core.sourceId;
    }
    const proven = data.items.find(
      (i) => i.type === "skill" && i.name === "First Aid",
    );
    proven.name = "Erste Hilfe";
    proven._stats ??= {};
    proven._stats.compendiumSource =
      "Compendium.cyberpunk-red-core.internal_skills.Item.8yxaK6GbNu59yxKH";
    const unknown = data.items.find(
      (i) => i.type === "skill" && i.name === "Accounting",
    );
    unknown.name = "Unproven historical skill";
    return { data, proven: proven._id, unknown: unknown._id };
  }, actorId);
  await openSidebarTab(page, "actors");
  await page
    .locator(`#actors [data-entry-id="${actorId}"]`)
    .click({ button: "right" });
  await page
    .locator("#context-menu")
    .getByText("Import Data", { exact: true })
    .click();
  const importer = page
    .locator(".application")
    .filter({ has: page.locator('input[type="file"]') });
  await importer.locator('input[type="file"]').setInputFiles({
    name: "legacy-skill-identity.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixture.data)),
  });
  await importer.locator('button[data-action="import"]').click();
  await expect(importer).toHaveCount(0);
  await page.waitForFunction(
    ({ id, skill }) =>
      game.actors.get(id).items.get(skill)?.name === "Erste Hilfe",
    { id: actorId, skill: fixture.proven },
  );
  const capture = () =>
    page.evaluate(
      ({ id, proven, unknown }) => {
        const actor = game.actors.get(id);
        const records = [proven, unknown].map((key) => {
          const item = actor.items.get(key);
          return {
            id: item.id,
            name: item.name,
            level: item.system.level,
            source: item._stats.compendiumSource,
            identity: item.flags[game.system.id]?.coreSkillId ?? null,
          };
        });
        return {
          actor: actor.id,
          itemIds: actor.items.map((i) => i.id),
          records,
        };
      },
      { id: actorId, proven: fixture.proven, unknown: fixture.unknown },
    );
  const before = await capture();
  expect(before.records.map((r) => r.identity)).toEqual([null, null]);
  await page.evaluate(() =>
    game.settings.set(game.system.id, "dataModelVersion", "51"),
  );
  await page.reload();
  const confirm = page.locator(
    '#cpr-migration [data-action="confirmMigration"]',
  );
  await expect(confirm).toBeVisible();
  await confirm.hover();
  await page.mouse.down();
  await expect(confirm).toHaveCount(0);
  await page.mouse.up();
  await expect
    .poll(
      () => page.evaluate(() => game.cpr.MigrationRunner.migrationSuccessful),
      { timeout: 90000 },
    )
    .toBe(true);
  await reloadReadyWorld(page);
  const after = await capture();
  expect(after.records[0]).toEqual({
    ...before.records[0],
    identity: "8yxaK6GbNu59yxKH",
  });
  expect(after.records[1]).toEqual(before.records[1]);
  expect(after.actor).toBe(before.actor);
  expect(after.itemIds).toEqual(before.itemIds);
  await reloadReadyWorld(page);
  expect(await capture()).toEqual(after);
});
