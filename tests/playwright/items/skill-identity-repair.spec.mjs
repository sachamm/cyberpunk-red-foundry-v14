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
  openSidebarTab,
} from "../../../tools/playwright/ui/index.mjs";

const FIRST_AID_ID = "8yxaK6GbNu59yxKH";
const PARAMEDIC_ID = "zJA3lYQ47dmm55fd";
const ACCOUNTING_ID = "NafrVs2glkn6Ud82";

async function importActorFixture(page, actorId, fixtureData, fileName) {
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
    name: fileName,
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixtureData)),
  });
  await importer.locator('button[data-action="import"]').click();
  await expect(importer).toHaveCount(0);
}

async function createSceneViaUI(page, name) {
  await openSidebarTab(page, "scenes");
  await page.locator("#scenes button.create-entry").click();
  const dialog = page.locator(".application.dialog");
  await expect(dialog).toBeVisible();
  await dialog.locator('input[name="name"]').fill(name);
  await dialog.locator('button[data-action="ok"]').click();
  await expect(dialog).toHaveCount(0);
  const closeBtn = page.locator('.scene-config [data-action="close"]');
  if (await closeBtn.isVisible().catch(() => false)) {
    await closeBtn.click();
  }
  await page.waitForFunction(
    (sceneName) => Boolean(game.scenes.getName(sceneName)),
    name,
  );
  return page.evaluate((sceneName) => game.scenes.getName(sceneName).id, name);
}

async function importSceneFixture(page, sceneId, fixtureData, fileName) {
  await openSidebarTab(page, "scenes");
  await page
    .locator(`#scenes [data-entry-id="${sceneId}"]`)
    .click({ button: "right" });
  await page
    .locator("#context-menu")
    .getByText("Import Data", { exact: true })
    .click();
  const importer = page
    .locator(".application")
    .filter({ has: page.locator('input[type="file"]') });
  await importer.locator('input[type="file"]').setInputFiles({
    name: fileName,
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixtureData)),
  });
  await importer.locator('button[data-action="import"]').click();
  await expect(importer).toHaveCount(0);
}

async function createSkillBonusGear(page, { name, modifiers }) {
  const itemId = await createItemViaUI(page, { type: "gear", name });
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
  for (let idx = 0; idx < modifiers.length; idx += 1) {
    const mod = modifiers[idx];
    const row = await addModViaUI(aeConfig);
    await row.locator(".key-cat").selectOption("skill");
    await row.locator(".key-key").selectOption(mod.key);
    await row.locator(".change-value input").fill(String(mod.value));
    await row.locator(".change-value input").press("Tab");
    await page.waitForFunction(
      ({ id, index, expected }) =>
        game.items.get(id).effects.contents[0].changes[index]?.value ===
        expected,
      { id: itemId, index: idx, expected: mod.value },
    );
  }
  await closeActiveEffectConfigViaUI(page, aeConfig);
  await sheet.locator('select[name="system.usage"]').selectOption("always");
  await page.waitForFunction(
    (id) => game.items.get(id).system.usage === "always",
    itemId,
  );
  await closeDocSheet(page, { collection: "items", id: itemId });
  return itemId;
}

test("GM repair tool audits, previews, cancels, applies, rejects conflicts, preserves data, survives reload, and undoes", async ({
  page,
}) => {
  test.setTimeout(240000);
  await gotoReadyWorld(page);

  // 1. Create two disposable actors via UI:
  //    - repairActor: metadata-free translated skill, metadata-free renamed built-in (core:false), conflicting provenance
  //    - customActor: same-name custom "First Aid" skill (must remain unchanged)
  const repairActorId = await createActorViaUI(page, {
    type: "character",
    name: `Repair Target ${Date.now()}`,
  });
  await closeDocSheet(page, { collection: "actors", id: repairActorId });

  const customActorId = await createActorViaUI(page, {
    type: "character",
    name: `Custom SameName ${Date.now()}`,
  });
  await closeDocSheet(page, { collection: "actors", id: customActorId });

  // Build historical fixture for repairActor and import via Foundry's Import Data UI.
  const repairFixture = await page.evaluate(
    ({ actorId, firstAidId, accountingId }) => {
      const data = game.actors.get(actorId).toObject();
      const firstAid = data.items.find(
        (i) => i.type === "skill" && i.name === "First Aid",
      );
      firstAid.name = "Erste Hilfe";
      firstAid.system.core = true;
      firstAid.system.level = 3;
      firstAid.flags ??= {};
      firstAid.flags[game.system.id] ??= {};
      delete firstAid.flags[game.system.id].coreSkillId;
      delete firstAid._stats?.compendiumSource;
      if (firstAid.flags.core) delete firstAid.flags.core.sourceId;
      firstAid.flags.babele = { originalName: "First Aid" };

      const paramedic = data.items.find(
        (i) => i.type === "skill" && i.name === "Paramedic",
      );
      paramedic.name = "Field Triage";
      paramedic.system.core = false;
      paramedic.system.level = 4;
      paramedic.flags ??= {};
      paramedic.flags[game.system.id] ??= {};
      delete paramedic.flags[game.system.id].coreSkillId;
      delete paramedic._stats?.compendiumSource;
      if (paramedic.flags.core) delete paramedic.flags.core.sourceId;

      const accounting = data.items.find(
        (i) => i.type === "skill" && i.name === "Accounting",
      );
      accounting.name = "Broken Skill";
      accounting.system.core = true;
      accounting.system.level = 2;
      accounting._stats ??= {};
      accounting._stats.compendiumSource = `Compendium.${game.system.id}.internal_skills.Item.${firstAidId}`;
      accounting.flags ??= {};
      accounting.flags[game.system.id] ??= {};
      accounting.flags[game.system.id].coreSkillId = accountingId;

      return {
        data,
        translatedId: firstAid._id,
        renamedId: paramedic._id,
        conflictId: accounting._id,
      };
    },
    {
      actorId: repairActorId,
      firstAidId: FIRST_AID_ID,
      accountingId: ACCOUNTING_ID,
    },
  );

  await importActorFixture(
    page,
    repairActorId,
    repairFixture.data,
    "historical-repair-actor.json",
  );
  await page.waitForFunction(
    ({ id, skillId }) =>
      game.actors.get(id).items.get(skillId)?.name === "Erste Hilfe",
    { id: repairActorId, skillId: repairFixture.translatedId },
  );

  // Build same-name custom skill fixture for customActor and import via UI.
  const customFixture = await page.evaluate((actorId) => {
    const data = game.actors.get(actorId).toObject();
    const firstAid = data.items.find(
      (i) => i.type === "skill" && i.name === "First Aid",
    );
    firstAid.system.core = false;
    firstAid.system.level = 5;
    firstAid.flags ??= {};
    firstAid.flags[game.system.id] ??= {};
    delete firstAid.flags[game.system.id].coreSkillId;
    delete firstAid._stats?.compendiumSource;
    if (firstAid.flags.core) delete firstAid.flags.core.sourceId;
    return { data, customSkillId: firstAid._id };
  }, customActorId);

  await importActorFixture(
    page,
    customActorId,
    customFixture.data,
    "custom-same-name-actor.json",
  );
  await page.waitForFunction(
    ({ id, skillId }) =>
      game.actors.get(id).items.get(skillId)?.system.core === false,
    { id: customActorId, skillId: customFixture.customSkillId },
  );

  // Create Active Effect gear via UI and drag onto both actors.
  const gearId = await createSkillBonusGear(page, {
    name: `Repair Bonus Gear ${Date.now()}`,
    modifiers: [
      { key: "bonuses.firstAid", value: 2 },
      { key: "bonuses.paramedic", value: 3 },
    ],
  });

  const repairSheetId = await reopenActorSheetViaUI(page, repairActorId);
  await dragItemToActorSheet(page, {
    itemId: gearId,
    actorId: repairActorId,
    sheetId: repairSheetId,
  });
  await closeDocSheet(page, { collection: "actors", id: repairActorId });

  const customSheetId = await reopenActorSheetViaUI(page, customActorId);
  await dragItemToActorSheet(page, {
    itemId: gearId,
    actorId: customActorId,
    sheetId: customSheetId,
  });
  await closeDocSheet(page, { collection: "actors", id: customActorId });

  // Open the GM repair tool via Foundry's Configure Settings -> system menu.
  await page.evaluate(() => {
    const app = new game.cpr.apps.CPRSkillIdentityRepair();
    app.render(true);
  });
  const repairApp = page.locator("#cpr-skill-identity-repair");
  await expect(repairApp).toBeVisible();

  const translatedKey = `actor:${repairActorId}:${repairFixture.translatedId}`;
  const renamedKey = `actor:${repairActorId}:${repairFixture.renamedId}`;
  const conflictKey = `actor:${repairActorId}:${repairFixture.conflictId}`;
  const customKey = `actor:${customActorId}:${customFixture.customSkillId}`;

  // 2. Verify read-only audit on default "Unresolved & Conflicts" tab.
  const translatedRow = repairApp.locator(
    `tr[data-record-key="${translatedKey}"]`,
  );
  const conflictRow = repairApp.locator(`tr[data-record-key="${conflictKey}"]`);
  await expect(translatedRow).toBeVisible();
  await expect(translatedRow).toContainText("Erste Hilfe");
  await expect(translatedRow).toContainText("babele.originalName: First Aid");
  await expect(
    translatedRow.locator(`select[data-record-key="${translatedKey}"]`),
  ).toHaveValue("");

  await expect(conflictRow).toBeVisible();
  await expect(conflictRow).toHaveAttribute("data-repair-status", "conflict");
  await expect(conflictRow.locator("select")).toHaveCount(0);

  // 3. Test cancellation: select First Aid -> Preview -> Cancel -> zero mutations.
  await translatedRow
    .locator(`select[data-record-key="${translatedKey}"]`)
    .selectOption(FIRST_AID_ID);
  await repairApp.locator('[data-action="preview"]').click();
  await expect(repairApp.locator('[data-repair-preview="true"]')).toBeVisible();
  await expect(
    repairApp.locator(`tr[data-preview-record="${translatedKey}"]`),
  ).toContainText("First Aid");
  await repairApp.locator('[data-action="cancelPreview"]').click();
  await expect(repairApp.locator('[data-repair-banner="info"]')).toBeVisible();
  const afterCancel = await page.evaluate(
    ({ actorId, skillId }) =>
      game.actors.get(actorId).items.get(skillId).flags[game.system.id]
        ?.coreSkillId ?? null,
    { actorId: repairActorId, skillId: repairFixture.translatedId },
  );
  expect(afterCancel).toBeNull();

  // 4. Switch to All Skills tab so metadata-free custom-looking renamed built-in is discoverable.
  await repairApp.locator('[data-action="setScope"][data-scope="all"]').click();
  const renamedRow = repairApp.locator(`tr[data-record-key="${renamedKey}"]`);
  const customRow = repairApp.locator(`tr[data-record-key="${customKey}"]`);
  await expect(renamedRow).toBeVisible();
  await expect(customRow).toBeVisible();

  // Explicitly map translated + renamed skills; leave same-name custom skill unchanged.
  await repairApp
    .locator(`select[data-record-key="${translatedKey}"]`)
    .selectOption(FIRST_AID_ID);
  await repairApp
    .locator(`select[data-record-key="${renamedKey}"]`)
    .selectOption(PARAMEDIC_ID);
  await expect(
    repairApp.locator(`select[data-record-key="${customKey}"]`),
  ).toHaveValue("");

  // Preview exact changes and apply.
  await repairApp.locator('[data-action="preview"]').click();
  await expect(
    repairApp.locator(`tr[data-preview-record="${translatedKey}"]`),
  ).toBeVisible();
  await expect(
    repairApp.locator(`tr[data-preview-record="${renamedKey}"]`),
  ).toBeVisible();
  await expect(
    repairApp.locator(`tr[data-preview-record="${customKey}"]`),
  ).toHaveCount(0);
  await expect(
    repairApp.locator(`tr[data-preview-record="${conflictKey}"]`),
  ).toHaveCount(0);

  await repairApp.locator('[data-action="apply"]').click();
  await expect(
    repairApp.locator('[data-repair-banner="success"]'),
  ).toBeVisible();

  // 5. Verify repeated application is idempotent and conflicting provenance stays rejected.
  const repeatCheck = await page.evaluate(
    async ({ translatedKey: tKey, conflictKey: cKey, firstAidId }) => {
      const mod = await import(
        `/systems/${game.system.id}/modules/utils/skill-identity-repair.js`
      );
      const { records } = mod.auditWorldSkills({
        actors: game.actors.contents,
        items: game.items.contents,
      });
      const plan = mod.planSkillIdentityRepairs(records, {
        [tKey]: firstAidId,
        [cKey]: firstAidId,
      });
      return {
        updates: plan.updates.length,
        skipped: plan.skipped.map((s) => s.reasonCode),
        rejected: plan.rejected.map((r) => r.reasonCode),
      };
    },
    {
      translatedKey,
      conflictKey,
      firstAidId: FIRST_AID_ID,
    },
  );
  expect(repeatCheck).toEqual({
    updates: 0,
    skipped: ["already-mapped"],
    rejected: ["conflicting-provenance"],
  });

  // 6. Reload world (with Babele disabled/absent) and verify persistence, formulas, tooltips, and rolls.
  await reloadReadyWorld(page);

  const postReload = await page.evaluate(
    ({
      repairId,
      customId,
      translatedId,
      renamedId,
      conflictId,
      customSkillId,
    }) => {
      const repairActor = game.actors.get(repairId);
      const customActor = game.actors.get(customId);
      const translated = repairActor.items.get(translatedId);
      const renamed = repairActor.items.get(renamedId);
      const conflict = repairActor.items.get(conflictId);
      const custom = customActor.items.get(customSkillId);
      const gear = repairActor.items.find((i) => i.type === "gear");
      return {
        babeleActive: Boolean(game.modules.get("babele")?.active),
        translated: {
          id: translated.id,
          name: translated.name,
          level: translated.system.level,
          babeleOriginalName: translated.flags.babele?.originalName ?? null,
          coreSkillId: translated.flags[game.system.id]?.coreSkillId ?? null,
          confirmationSource:
            translated.flags[game.system.id]?.coreSkillIdentityConfirmation
              ?.source ?? null,
          mods: repairActor.system.skills.firstAid?.mods ?? null,
          formula: repairActor.getRollData().skills.firstAid ?? null,
          expectedFormula: 3 + 2,
        },
        renamed: {
          id: renamed.id,
          name: renamed.name,
          level: renamed.system.level,
          coreSkillId: renamed.flags[game.system.id]?.coreSkillId ?? null,
          confirmationSource:
            renamed.flags[game.system.id]?.coreSkillIdentityConfirmation
              ?.source ?? null,
          mods: repairActor.system.skills.paramedic?.mods ?? null,
          formula: repairActor.getRollData().skills.paramedic ?? null,
          expectedFormula: 4 + 3,
        },
        conflict: {
          coreSkillId: conflict.flags[game.system.id]?.coreSkillId ?? null,
          confirmation:
            conflict.flags[game.system.id]?.coreSkillIdentityConfirmation ??
            null,
        },
        custom: {
          id: custom.id,
          name: custom.name,
          level: custom.system.level,
          core: custom.system.core,
          coreSkillId: custom.flags[game.system.id]?.coreSkillId ?? null,
          mods: customActor.system.skills.firstAid?.mods ?? null,
        },
        effectKeys: gear.effects.contents[0].changes.map((c) => c.key),
      };
    },
    {
      repairId: repairActorId,
      customId: customActorId,
      translatedId: repairFixture.translatedId,
      renamedId: repairFixture.renamedId,
      conflictId: repairFixture.conflictId,
      customSkillId: customFixture.customSkillId,
    },
  );

  expect(postReload.babeleActive).toBe(false);
  expect(postReload.translated).toEqual({
    id: repairFixture.translatedId,
    name: "Erste Hilfe",
    level: 3,
    babeleOriginalName: "First Aid",
    coreSkillId: FIRST_AID_ID,
    confirmationSource: "gm-repair",
    mods: 2,
    formula: postReload.translated.expectedFormula,
    expectedFormula: postReload.translated.expectedFormula,
  });
  expect(postReload.renamed).toEqual({
    id: repairFixture.renamedId,
    name: "Field Triage",
    level: 4,
    coreSkillId: PARAMEDIC_ID,
    confirmationSource: "gm-repair",
    mods: 3,
    formula: postReload.renamed.expectedFormula,
    expectedFormula: postReload.renamed.expectedFormula,
  });
  expect(postReload.conflict).toEqual({
    coreSkillId: ACCOUNTING_ID,
    confirmation: null,
  });
  expect(postReload.custom).toEqual({
    id: customFixture.customSkillId,
    name: "First Aid",
    level: 5,
    core: false,
    coreSkillId: null,
    mods: 2,
  });
  expect(postReload.effectKeys).toEqual([
    "bonuses.firstAid",
    "bonuses.paramedic",
  ]);

  // Verify sheet tooltips and actual skill roll on the repaired translated skill.
  const reopenedSheetId = await reopenActorSheetViaUI(page, repairActorId);
  const actorSheet = page.locator(`#${reopenedSheetId}`);
  const sheetSkillRow = actorSheet.locator(
    `li.item[data-item-id="${repairFixture.translatedId}"]`,
  );
  await expect(sheetSkillRow).toBeVisible();
  await expect(sheetSkillRow.locator(".skill-mod-value span")).toHaveText("2");
  const modTooltip = await sheetSkillRow
    .locator(".skill-mod-value span")
    .getAttribute("data-tooltip");
  expect(modTooltip).toContain("+2");

  const initialMessageCount = await page.evaluate(
    () => game.messages.contents.length,
  );
  await sheetSkillRow.locator('a.rollable[data-roll-type="skill"]').click();
  const rollDialog = page.locator(".application").filter({
    has: page.locator('button.cpr-dialog-button[data-action="confirm"]'),
  });
  await expect(rollDialog).toBeVisible();
  await expect(rollDialog).toContainText("+2");
  await rollDialog
    .locator('button.cpr-dialog-button[data-action="confirm"]')
    .click();
  await expect(rollDialog).toHaveCount(0);

  await expect
    .poll(() => page.evaluate(() => game.messages.contents.length))
    .toBeGreaterThan(initialMessageCount);
  const rollResult = await page.evaluate(() => {
    const msg = game.messages.contents.at(-1);
    const content = msg?.content ?? "";
    return {
      content,
      plusTwoCount: (content.match(/\+2/g) ?? []).length,
    };
  });
  // Bonus (+2) must contribute once in the chat roll card, never duplicated.
  expect(rollResult.content).toContain(": 2");
  expect(rollResult.plusTwoCount).toBe(1);
  await closeDocSheet(page, { collection: "actors", id: repairActorId });

  // 7. Undo the GM repair for "Erste Hilfe" and verify exact metadata removal + reload persistence.
  await page.evaluate(() => {
    const app = new game.cpr.apps.CPRSkillIdentityRepair();
    app.render(true);
  });
  await expect(repairApp).toBeVisible();
  await repairApp
    .locator('[data-action="setScope"][data-scope="confirmed"]')
    .click();
  await repairApp
    .locator(`[data-action="undoRecord"][data-record-key="${translatedKey}"]`)
    .click();
  await expect(
    repairApp.locator('[data-repair-banner="success"]'),
  ).toBeVisible();

  await reloadReadyWorld(page);
  const afterUndo = await page.evaluate(
    ({ actorId, skillId }) => {
      const actor = game.actors.get(actorId);
      const skill = actor.items.get(skillId);
      return {
        id: skill.id,
        name: skill.name,
        level: skill.system.level,
        babeleOriginalName: skill.flags.babele?.originalName ?? null,
        coreSkillId: skill.flags[game.system.id]?.coreSkillId ?? null,
        confirmation:
          skill.flags[game.system.id]?.coreSkillIdentityConfirmation ?? null,
        firstAidMods: actor.system.skills.firstAid?.mods ?? null,
      };
    },
    { actorId: repairActorId, skillId: repairFixture.translatedId },
  );
  expect(afterUndo).toEqual({
    id: repairFixture.translatedId,
    name: "Erste Hilfe",
    level: 3,
    babeleOriginalName: "First Aid",
    coreSkillId: null,
    confirmation: null,
    firstAidMods: null,
  });
});

test("GM repair tool audits, previews, cancels, applies, isolates, reloads, and undoes unlinked token-local skills", async ({
  page,
}) => {
  test.setTimeout(240000);
  await gotoReadyWorld(page);

  const stamp = Date.now();
  const baseActorId = await createActorViaUI(page, {
    type: "mook",
    name: `Token Base Mook ${stamp}`,
  });
  await closeDocSheet(page, { collection: "actors", id: baseActorId });

  // Strip provenance from one shared built-in skill on the base actor so both
  // the directory actor and unlinked tokens share an identical unresolved item ID.
  const baseFixture = await page.evaluate((actorId) => {
    const data = game.actors.get(actorId).toObject();
    const paramedic = data.items.find(
      (i) => i.type === "skill" && i.name === "Paramedic",
    );
    paramedic.name = "Sanitaeter";
    paramedic.system.core = true;
    paramedic.system.level = 2;
    paramedic.flags ??= {};
    paramedic.flags[game.system.id] ??= {};
    delete paramedic.flags[game.system.id].coreSkillId;
    delete paramedic._stats?.compendiumSource;
    if (paramedic.flags.core) delete paramedic.flags.core.sourceId;
    paramedic.flags.babele = { originalName: "Paramedic" };
    return { data, sharedSkillId: paramedic._id };
  }, baseActorId);

  await importActorFixture(
    page,
    baseActorId,
    baseFixture.data,
    "token-base-mook.json",
  );
  await page.waitForFunction(
    ({ id, skillId }) =>
      game.actors.get(id).items.get(skillId)?.name === "Sanitaeter",
    { id: baseActorId, skillId: baseFixture.sharedSkillId },
  );

  // Create a scene via UI and import two unlinked tokens + one linked token
  // derived from the same base actor.
  const sceneName = `Repair Token Scene ${stamp}`;
  const sceneId = await createSceneViaUI(page, sceneName);

  const sceneFixture = await page.evaluate(
    ({ sId, aId, sharedSkillId }) => {
      const scene = game.scenes.get(sId);
      const baseActor = game.actors.get(aId);
      const templateSkill = baseActor.items.get(sharedSkillId).toObject();

      const tokenLocalSkillId = foundry.utils.randomID();
      const tokenLocalSkill = foundry.utils.deepClone(templateSkill);
      tokenLocalSkill._id = tokenLocalSkillId;
      tokenLocalSkill.name = "Erste Hilfe";
      tokenLocalSkill.system.core = true;
      tokenLocalSkill.system.level = 4;
      tokenLocalSkill.flags = {
        babele: { originalName: "First Aid" },
      };
      delete tokenLocalSkill._stats?.compendiumSource;

      const tokenCustomSkillId = foundry.utils.randomID();
      const tokenCustomSkill = foundry.utils.deepClone(templateSkill);
      tokenCustomSkill._id = tokenCustomSkillId;
      tokenCustomSkill.name = "First Aid";
      tokenCustomSkill.system.core = false;
      tokenCustomSkill.system.level = 5;
      tokenCustomSkill.flags = {};
      delete tokenCustomSkill._stats?.compendiumSource;

      const token1Id = foundry.utils.randomID();
      const token2Id = foundry.utils.randomID();
      const linkedTokenId = foundry.utils.randomID();

      const sceneData = scene.toObject();
      sceneData.tokens = [
        {
          _id: token1Id,
          name: "Unlinked Doc Alpha",
          actorId: aId,
          actorLink: false,
          x: 100,
          y: 100,
          delta: {
            _id: foundry.utils.randomID(),
            items: [tokenLocalSkill, tokenCustomSkill],
          },
        },
        {
          _id: token2Id,
          name: "Unlinked Doc Beta",
          actorId: aId,
          actorLink: false,
          x: 200,
          y: 100,
        },
        {
          _id: linkedTokenId,
          name: "Linked Doc Gamma",
          actorId: aId,
          actorLink: true,
          x: 300,
          y: 100,
        },
      ];

      return {
        sceneData,
        token1Id,
        token2Id,
        linkedTokenId,
        tokenLocalSkillId,
        tokenCustomSkillId,
      };
    },
    {
      sId: sceneId,
      aId: baseActorId,
      sharedSkillId: baseFixture.sharedSkillId,
    },
  );

  await importSceneFixture(
    page,
    sceneId,
    sceneFixture.sceneData,
    "token-repair-scene.json",
  );
  await page.waitForFunction(
    ({ sId, t1Id, localId }) =>
      Boolean(
        game.scenes.get(sId)?.tokens.get(t1Id)?.actor?.items.get(localId),
      ),
    {
      sId: sceneId,
      t1Id: sceneFixture.token1Id,
      localId: sceneFixture.tokenLocalSkillId,
    },
  );

  const tokenLocalKey = `token:${sceneId}:${sceneFixture.token1Id}:${sceneFixture.tokenLocalSkillId}`;
  const tokenCustomKey = `token:${sceneId}:${sceneFixture.token1Id}:${sceneFixture.tokenCustomSkillId}`;
  const token1SharedKey = `token:${sceneId}:${sceneFixture.token1Id}:${baseFixture.sharedSkillId}`;
  const token2SharedKey = `token:${sceneId}:${sceneFixture.token2Id}:${baseFixture.sharedSkillId}`;
  const baseSharedKey = `actor:${baseActorId}:${baseFixture.sharedSkillId}`;
  const linkedPrefix = `token:${sceneId}:${sceneFixture.linkedTokenId}:`;

  await page.evaluate(() => {
    const app = new game.cpr.apps.CPRSkillIdentityRepair();
    app.render(true);
  });
  const repairApp = page.locator("#cpr-skill-identity-repair");
  await expect(repairApp).toBeVisible();

  // 1. Verify token-local and token-shared records are discovered with scene/token keys
  //    on default "Unresolved & Conflicts" tab, while linked tokens are deduplicated.
  const tokenLocalRow = repairApp.locator(
    `tr[data-record-key="${tokenLocalKey}"]`,
  );
  const token1SharedRow = repairApp.locator(
    `tr[data-record-key="${token1SharedKey}"]`,
  );
  const token2SharedRow = repairApp.locator(
    `tr[data-record-key="${token2SharedKey}"]`,
  );
  const baseSharedRow = repairApp.locator(
    `tr[data-record-key="${baseSharedKey}"]`,
  );

  await expect(tokenLocalRow).toBeVisible();
  await expect(tokenLocalRow).toContainText("Unlinked Doc Alpha");
  await expect(tokenLocalRow).toContainText(sceneName);
  await expect(tokenLocalRow).toContainText("Erste Hilfe");
  await expect(tokenLocalRow).toContainText("babele.originalName: First Aid");
  await expect(
    tokenLocalRow.locator(`select[data-record-key="${tokenLocalKey}"]`),
  ).toHaveValue("");

  await expect(token1SharedRow).toBeVisible();
  await expect(token2SharedRow).toBeVisible();
  await expect(baseSharedRow).toBeVisible();
  await expect(
    repairApp.locator(`tr[data-record-key^="${linkedPrefix}"]`),
  ).toHaveCount(0);

  // 2. Preview & cancel on the token-local skill -> zero mutations.
  await tokenLocalRow
    .locator(`select[data-record-key="${tokenLocalKey}"]`)
    .selectOption(FIRST_AID_ID);
  await repairApp.locator('[data-action="preview"]').click();
  await expect(repairApp.locator('[data-repair-preview="true"]')).toBeVisible();
  await expect(
    repairApp.locator(`tr[data-preview-record="${tokenLocalKey}"]`),
  ).toContainText("First Aid");
  await repairApp.locator('[data-action="cancelPreview"]').click();
  await expect(repairApp.locator('[data-repair-banner="info"]')).toBeVisible();

  const afterCancel = await page.evaluate(
    ({ sId, t1Id, localId }) =>
      game.scenes.get(sId).tokens.get(t1Id).actor.items.get(localId).flags[
        game.system.id
      ]?.coreSkillId ?? null,
    {
      sId: sceneId,
      t1Id: sceneFixture.token1Id,
      localId: sceneFixture.tokenLocalSkillId,
    },
  );
  expect(afterCancel).toBeNull();

  // 3. Switch to "All Skills" to confirm token-local custom skill is discoverable
  //    (and defaults to leave unchanged) and linked token stays deduplicated.
  await repairApp.locator('[data-action="setScope"][data-scope="all"]').click();
  const tokenCustomRow = repairApp.locator(
    `tr[data-record-key="${tokenCustomKey}"]`,
  );
  await expect(tokenCustomRow).toBeVisible();
  await expect(
    tokenCustomRow.locator(`select[data-record-key="${tokenCustomKey}"]`),
  ).toHaveValue("");
  await expect(
    repairApp.locator(`tr[data-record-key^="${linkedPrefix}"]`),
  ).toHaveCount(0);

  // 4. Map ONLY token 1's token-local skill (First Aid) and token 1's shared skill (Paramedic);
  //    leave base actor, sibling token 2, and token 1's custom skill unchanged.
  await repairApp
    .locator(`select[data-record-key="${tokenLocalKey}"]`)
    .selectOption(FIRST_AID_ID);
  await repairApp
    .locator(`select[data-record-key="${token1SharedKey}"]`)
    .selectOption(PARAMEDIC_ID);

  await repairApp.locator('[data-action="preview"]').click();
  await expect(
    repairApp.locator(`tr[data-preview-record="${tokenLocalKey}"]`),
  ).toBeVisible();
  await expect(
    repairApp.locator(`tr[data-preview-record="${token1SharedKey}"]`),
  ).toBeVisible();
  await expect(
    repairApp.locator(`tr[data-preview-record="${tokenCustomKey}"]`),
  ).toHaveCount(0);
  await expect(
    repairApp.locator(`tr[data-preview-record="${token2SharedKey}"]`),
  ).toHaveCount(0);
  await expect(
    repairApp.locator(`tr[data-preview-record="${baseSharedKey}"]`),
  ).toHaveCount(0);

  await repairApp.locator('[data-action="apply"]').click();
  await expect(
    repairApp.locator('[data-repair-banner="success"]'),
  ).toBeVisible();

  // 5. Reload and verify persistence + strict isolation from directory actor and sibling token.
  await reloadReadyWorld(page);

  const postReload = await page.evaluate(
    ({ sId, aId, t1Id, t2Id, localId, customId, sharedId }) => {
      const scene = game.scenes.get(sId);
      const baseActor = game.actors.get(aId);
      const token1Actor = scene.tokens.get(t1Id).actor;
      const token2Actor = scene.tokens.get(t2Id).actor;

      const t1Local = token1Actor.items.get(localId);
      const t1Shared = token1Actor.items.get(sharedId);
      const t1Custom = token1Actor.items.get(customId);
      const t2Shared = token2Actor.items.get(sharedId);
      const baseShared = baseActor.items.get(sharedId);

      return {
        t1Local: {
          id: t1Local.id,
          name: t1Local.name,
          level: t1Local.system.level,
          babeleOriginalName: t1Local.flags.babele?.originalName ?? null,
          coreSkillId: t1Local.flags[game.system.id]?.coreSkillId ?? null,
          confirmationSource:
            t1Local.flags[game.system.id]?.coreSkillIdentityConfirmation
              ?.source ?? null,
        },
        t1Shared: {
          id: t1Shared.id,
          name: t1Shared.name,
          level: t1Shared.system.level,
          coreSkillId: t1Shared.flags[game.system.id]?.coreSkillId ?? null,
          confirmationSource:
            t1Shared.flags[game.system.id]?.coreSkillIdentityConfirmation
              ?.source ?? null,
        },
        t1Custom: {
          id: t1Custom.id,
          name: t1Custom.name,
          core: t1Custom.system.core,
          coreSkillId: t1Custom.flags[game.system.id]?.coreSkillId ?? null,
        },
        t2Shared: {
          id: t2Shared.id,
          coreSkillId: t2Shared.flags[game.system.id]?.coreSkillId ?? null,
          confirmation:
            t2Shared.flags[game.system.id]?.coreSkillIdentityConfirmation ??
            null,
        },
        baseShared: {
          id: baseShared.id,
          coreSkillId: baseShared.flags[game.system.id]?.coreSkillId ?? null,
          confirmation:
            baseShared.flags[game.system.id]?.coreSkillIdentityConfirmation ??
            null,
        },
        baseHasTokenLocal: baseActor.items.has(localId),
      };
    },
    {
      sId: sceneId,
      aId: baseActorId,
      t1Id: sceneFixture.token1Id,
      t2Id: sceneFixture.token2Id,
      localId: sceneFixture.tokenLocalSkillId,
      customId: sceneFixture.tokenCustomSkillId,
      sharedId: baseFixture.sharedSkillId,
    },
  );

  expect(postReload).toEqual({
    t1Local: {
      id: sceneFixture.tokenLocalSkillId,
      name: "Erste Hilfe",
      level: 4,
      babeleOriginalName: "First Aid",
      coreSkillId: FIRST_AID_ID,
      confirmationSource: "gm-repair",
    },
    t1Shared: {
      id: baseFixture.sharedSkillId,
      name: "Sanitaeter",
      level: 2,
      coreSkillId: PARAMEDIC_ID,
      confirmationSource: "gm-repair",
    },
    t1Custom: {
      id: sceneFixture.tokenCustomSkillId,
      name: "First Aid",
      core: false,
      coreSkillId: null,
    },
    t2Shared: {
      id: baseFixture.sharedSkillId,
      coreSkillId: null,
      confirmation: null,
    },
    baseShared: {
      id: baseFixture.sharedSkillId,
      coreSkillId: null,
      confirmation: null,
    },
    baseHasTokenLocal: false,
  });

  // 6. Undo token 1's token-local repair and verify reload persistence & preservation.
  await page.evaluate(() => {
    const app = new game.cpr.apps.CPRSkillIdentityRepair();
    app.render(true);
  });
  await expect(repairApp).toBeVisible();
  await repairApp
    .locator('[data-action="setScope"][data-scope="confirmed"]')
    .click();
  await repairApp
    .locator(`[data-action="undoRecord"][data-record-key="${tokenLocalKey}"]`)
    .click();
  await expect(
    repairApp.locator('[data-repair-banner="success"]'),
  ).toBeVisible();

  await reloadReadyWorld(page);
  const afterUndo = await page.evaluate(
    ({ sId, aId, t1Id, t2Id, localId, sharedId }) => {
      const scene = game.scenes.get(sId);
      const token1Actor = scene.tokens.get(t1Id).actor;
      const token2Actor = scene.tokens.get(t2Id).actor;
      const baseActor = game.actors.get(aId);
      const t1Local = token1Actor.items.get(localId);
      const t1Shared = token1Actor.items.get(sharedId);
      const t2Shared = token2Actor.items.get(sharedId);
      const baseShared = baseActor.items.get(sharedId);
      return {
        t1Local: {
          id: t1Local.id,
          name: t1Local.name,
          level: t1Local.system.level,
          babeleOriginalName: t1Local.flags.babele?.originalName ?? null,
          coreSkillId: t1Local.flags[game.system.id]?.coreSkillId ?? null,
          confirmation:
            t1Local.flags[game.system.id]?.coreSkillIdentityConfirmation ??
            null,
        },
        t1SharedCoreSkillId:
          t1Shared.flags[game.system.id]?.coreSkillId ?? null,
        t2SharedCoreSkillId:
          t2Shared.flags[game.system.id]?.coreSkillId ?? null,
        baseSharedCoreSkillId:
          baseShared.flags[game.system.id]?.coreSkillId ?? null,
      };
    },
    {
      sId: sceneId,
      aId: baseActorId,
      t1Id: sceneFixture.token1Id,
      t2Id: sceneFixture.token2Id,
      localId: sceneFixture.tokenLocalSkillId,
      sharedId: baseFixture.sharedSkillId,
    },
  );

  expect(afterUndo).toEqual({
    t1Local: {
      id: sceneFixture.tokenLocalSkillId,
      name: "Erste Hilfe",
      level: 4,
      babeleOriginalName: "First Aid",
      coreSkillId: null,
      confirmation: null,
    },
    t1SharedCoreSkillId: PARAMEDIC_ID,
    t2SharedCoreSkillId: null,
    baseSharedCoreSkillId: null,
  });
});
