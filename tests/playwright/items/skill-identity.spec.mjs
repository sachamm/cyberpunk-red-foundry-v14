import { test, expect } from "@playwright/test";
import {
  gotoReadyWorld,
  reloadReadyWorld,
} from "../../../tools/playwright/session/world.mjs";
import {
  createActorViaUI,
  createItemViaUI,
  expectSheetRendered,
  closeDocSheet,
  reopenActorSheetViaUI,
  createEffectViaUI,
  addModViaUI,
  closeActiveEffectConfigViaUI,
  dragItemToActorSheet,
} from "../../../tools/playwright/ui/index.mjs";

for (const type of ["character", "mook"]) {
  test(`${type} retains seeded skill identity and legacy effect/formula values after reload`, async ({
    page,
  }) => {
    test.setTimeout(180000);
    await gotoReadyWorld(page);
    const actorId = await createActorViaUI(page, {
      type,
      name: `Identity ${type} ${Date.now()}`,
    });
    await closeDocSheet(page, { collection: "actors", id: actorId });
    const itemId = await createItemViaUI(page, {
      type: "gear",
      name: `Identity effect ${Date.now()}`,
    });
    const itemSheet = await expectSheetRendered(page, {
      collection: "items",
      id: itemId,
    });
    const sheet = page.locator(`#${itemSheet}`);
    await sheet.locator('a.tab-label[data-tab="item-effects"]').click();
    const { aeConfig } = await createEffectViaUI(page, sheet, {
      ownerType: "item",
      ownerId: itemId,
    });
    await aeConfig.locator('nav [data-tab="changes"]').click();
    const row = await addModViaUI(aeConfig);
    await row.locator(".key-cat").selectOption("skill");
    await row.locator(".key-key").selectOption("bonuses.firstAid");
    await row.locator(".change-value input").fill("2");
    await row.locator(".change-value input").press("Tab");
    await page.waitForFunction(
      (id) => game.items.get(id).effects.contents[0].changes[0]?.value === 2,
      itemId,
    );
    await closeActiveEffectConfigViaUI(page, aeConfig);
    await sheet.locator('select[name="system.usage"]').selectOption("always");
    await page.waitForFunction(
      (id) => game.items.get(id).system.usage === "always",
      itemId,
    );
    await closeDocSheet(page, { collection: "items", id: itemId });
    const actorSheet = await reopenActorSheetViaUI(page, actorId);
    await dragItemToActorSheet(page, { itemId, actorId, sheetId: actorSheet });
    const capture = () =>
      page.evaluate((id) => {
        const actor = game.actors.get(id);
        const skill = actor.itemTypes.skill.find((s) => s.name === "First Aid");
        return {
          id: skill.id,
          name: skill.name,
          identity: skill.flags[game.system.id]?.coreSkillId,
          mods: actor.system.skills.firstAid.mods,
          formula: actor.getRollData().skills.firstAid,
          keys: actor.items
            .find((i) => i.type === "gear")
            .effects.contents[0].changes.map((c) => c.key),
        };
      }, actorId);
    await expect.poll(async () => (await capture()).mods).toBe(2);
    const before = await capture();
    expect(before.identity).toBe("8yxaK6GbNu59yxKH");
    expect(before.formula).toBe(4);
    expect(before.keys).toEqual(["bonuses.firstAid"]);
    await reloadReadyWorld(page);
    expect(await capture()).toEqual(before);
  });
}

test("migration 52 backfills only proven identities and reports unresolved core records", async ({
  page,
}) => {
  await gotoReadyWorld(page);
  const result = await page.evaluate(async () => {
    const { default: Migration } = await import(
      `/systems/${game.system.id}/modules/system/migrate/scripts/052-core-skill-identity.js`
    );
    const migration = new Migration();
    const docs = [
      {
        _id: "proven",
        type: "skill",
        name: "Erste Hilfe",
        system: { core: true },
        _stats: {
          compendiumSource:
            "Compendium.cyberpunk-red-core.internal_skills.Item.8yxaK6GbNu59yxKH",
        },
        flags: { babele: { originalName: "First Aid" } },
      },
      {
        _id: "unknown",
        type: "skill",
        name: "First Aid",
        system: { core: true },
      },
      {
        _id: "custom",
        type: "skill",
        name: "First Aid",
        system: { core: false },
      },
    ];
    const before = structuredClone(docs);
    for (const doc of docs) await migration.updateItem(doc);
    const once = structuredClone(docs);
    for (const doc of docs) await migration.updateItem(doc);
    return {
      before,
      once,
      twice: docs,
      unresolved: [...migration.unresolved.keys()],
    };
  });
  expect(result.once[0].flags["cyberpunk-red-core"].coreSkillId).toBe(
    "8yxaK6GbNu59yxKH",
  );
  expect(result.once[0].name).toBe(result.before[0].name);
  expect(result.once[0]._id).toBe(result.before[0]._id);
  expect(result.once.slice(1)).toEqual(result.before.slice(1));
  expect(result.twice).toEqual(result.once);
  expect(result.unresolved).toEqual(["unknown"]);
});
