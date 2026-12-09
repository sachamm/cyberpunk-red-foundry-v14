import path from "node:path";
import { chromium, test, expect } from "@playwright/test";
import {
  readSession,
  resolveHarnessConfig,
  STORAGE_STATE,
} from "../../../tools/playwright/config/harness-config.mjs";
import { buildSyntheticWorld } from "../../../tools/playwright/bin/build-synthetic-world.mjs";
import { importWorldArchive } from "../../../tools/playwright/session/archive-import.mjs";
import {
  joinAsFullGM,
  joinAsGM,
  launchExistingWorld,
  resetWorldUserPasswords,
} from "../../../tools/playwright/setup/foundry-setup.mjs";

/**
 * Synthetic upgrade-path coverage for every migration script a supported
 * upgrade can run: Foundry v12 + CPR-C 0.92.x -> this fork on Foundry v14.
 * The world's shell claims CPR-C v0.92.4 (the recommended source release),
 * but its dataModelVersion stamp is "34" - the minimum supported data model,
 * shipped with 0.92.0 - deliberately older than the shell so a single
 * migration pass runs every script from 035 to the latest data model,
 * including 035-038, which a real 0.92.4 upgrade would never run. The target
 * stamp is read from the running system, so adding a migration script does
 * not require editing this spec.
 *
 * The test drives the full migration UI, asserts the outcome stamp, relaunches
 * the world to prove no second migration is offered, then collects every
 * top-level document once and checks each post-migration shape in Node.
 *
 * IMPORTANT: this spec stops and starts worlds on the shared Foundry instance
 * that globalSetup booted (the ephemeral harness world is active when this
 * file starts). It must leave the ephemeral world active again with a fresh GM
 * session saved (afterAll), or every later spec file hangs at /game.
 *
 * Note that while ANY world is active, Foundry's server redirects
 * GET /setup away from the setup screen. No browser context can reach the
 * setup screen until the active world is stopped. The test therefore joins
 * whatever world is active as a full GM and calls game.shutDown() before
 * touching the setup screen. All setup/join work happens on a page in a fresh
 * browser context (withCleanPage) that carries no stored session; the default
 * test page is deliberately never used.
 */

const SYSTEM_ID = "cyberpunk-red-core";
const WORLD_ID = "synthetic-migration-coverage";
const ZIP_PATH = path.resolve(".playwright", "fixtures", `${WORLD_ID}.zip`);
// The fixture's pre-migration stamp. The post-migration stamp is the running
// system's latest data model version, read in the test.
const PREVIOUS_STAMP = 34;

const IDS = {
  cyberdeck: "AUMkHYqfODTjgtMD",
  stunGun: "yJ8sMz4BMgQ7ZH3K",
  rubberAmmo: "WOJD6hQVUVEK8AsJ",
  clothingUpgrade: "ajAbsPsSmQxsBbKn",
  wolvers: "9pZMYMlVFeWDS56L",
  techRole: "f815HiiDpThbd7eY",
  medtechRole: "MedtechRole00000",
  bottoms: "yU8v6k5o1hbnsQnX",
  lootBox: "GqYz689ddSKQHMen",
  metalgear: "hgYX1T8OCsSUL5zC",
  v: "CharActorId00001",
};

/** The five fixture actors; the sixth is the system-created Black ICE template. */
const FIXTURE_ACTOR_IDS = [
  "BlackIceActor001",
  "CharActorId00001",
  "ContainerActor01",
  "DemonActorId0001",
  "MookActorId00001",
];

const MAKER_SKILL_NAMES = [
  "Air Vehicle Tech",
  "Basic Tech",
  "Cybertech",
  "Electronics/Security Tech",
  "Land Vehicle Tech",
  "Sea Vehicle Tech",
  "Weaponstech",
].sort();

// bump up the test timeout since we're starting/stopping new worlds
test.describe.configure({ mode: "serial", timeout: 900_000 });

let activeWorldId;

test.beforeAll(async () => {
  const session = readSession();
  if (!session?.worldId) {
    throw new Error(
      "harness session (session.json) is missing; globalSetup did not run",
    );
  }
  activeWorldId = session.worldId;
  await buildSyntheticWorld({ outZipPath: ZIP_PATH });
});

async function withCleanPage(fn) {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    return await fn(page, context);
  } finally {
    await browser.close().catch(() => {});
  }
}

async function worldIsActive(config) {
  try {
    const response = await fetch(`${config.url}/setup`, { redirect: "follow" });
    return new URL(response.url).pathname.endsWith("/join");
  } catch {
    return true;
  }
}

async function expectWorldStopped(page, config) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (!(await worldIsActive(config))) return;
    await page.waitForTimeout(1000);
  }
  throw new Error("The active world did not stop after game.shutDown().");
}

async function stopActiveWorld(page, config) {
  if (!(await worldIsActive(config))) return;
  await joinAsFullGM(page, config, { password: "" });
  await page.evaluate(() => game.shutDown());
  await expectWorldStopped(page, config);
}

test("upgrades synthetic-migration-coverage from dm34/0.92.0 to the latest data model", async () => {
  const config = resolveHarnessConfig({
    mode: "test",
    dataPathMode: "isolated",
  });

  await importWorldArchive({
    archivePath: ZIP_PATH,
    dataPath: config.dataPath,
    force: true,
  });

  await withCleanPage(async (page) => {
    await stopActiveWorld(page, config);
    activeWorldId = null;

    await resetWorldUserPasswords(page, { config, worldId: WORLD_ID });

    await launchExistingWorld(page, { config, worldId: WORLD_ID });
    activeWorldId = WORLD_ID;

    await joinAsFullGM(page, config, { password: "" });

    const releaseGeneration = await page.evaluate(
      () => game.release.generation,
    );
    expect(
      releaseGeneration,
      "this spec requires Foundry v14 (the fixture is a v12 world)",
    ).toBe(14);

    const latestStamp = await page.evaluate(
      () => game.cpr.MigrationRunner.newDataModelVersion,
    );
    // Guard against reading a broken value: the fixture must migrate forward.
    expect(latestStamp, "latest data model version").toBeGreaterThan(
      PREVIOUS_STAMP,
    );
    const STAMP = { previous: PREVIOUS_STAMP, current: latestStamp };

    const preStamp = await page.evaluate(() =>
      game.settings.get(game.system.id, "dataModelVersion"),
    );
    expect(
      preStamp,
      `the fixture world must be stamped at data model 34 before migration`,
    ).toBe("34");

    // The system migration dialog must appear once the world is ready, something
    // is wrong if it does not.
    const confirmButton = page.locator(
      "#cpr-migration .migration-button[data-action='confirmMigration']",
    );
    try {
      await confirmButton.waitFor({ state: "visible", timeout: 120_000 });
    } catch {
      throw new Error(
        `The CPR migration dialog never appeared for '${WORLD_ID}'. ` +
          "If the world's dataModelVersion stamp is missing or 'newCprWorld', " +
          "needsMigration compares NaN < latest (false) and all migrations are " +
          "silently skipped - the lost-stamp regression this spec guards.",
      );
    }

    const box = await confirmButton.boundingBox();
    expect(box, "confirm button has no bounding box").toBeTruthy();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(1500);
    await page.mouse.up();

    await page.waitForFunction(
      () => {
        const MR = game.cpr?.MigrationRunner;
        return (
          !!MR && (MR.migrationSuccessful === true || MR.error !== undefined)
        );
      },
      null,
      { timeout: 300_000 },
    );

    const outcome = await page.evaluate(() => ({
      successful: game.cpr.MigrationRunner.migrationSuccessful,
      error: game.cpr.MigrationRunner.error
        ? String(game.cpr.MigrationRunner.error.message)
        : null,
      stamp: game.settings.get(game.system.id, "dataModelVersion"),
    }));
    expect(
      outcome.error,
      `migration reported an error for '${WORLD_ID}': ${outcome.error}`,
    ).toBeNull();
    expect(
      outcome.successful,
      `MigrationRunner did not report a successful migration for '${WORLD_ID}'`,
    ).toBe(true);
    expect(
      outcome.stamp,
      `dataModelVersion stamp was not written after migrating '${WORLD_ID}'`,
    ).toBe(String(latestStamp));

    await page.evaluate(async () => {
      await game.settings.set(game.system.id, "justMigrated", false);
    });

    await page.evaluate(() => game.shutDown());
    await expectWorldStopped(page, config);
    activeWorldId = null;

    await launchExistingWorld(page, { config, worldId: WORLD_ID });
    activeWorldId = WORLD_ID;
    await joinAsFullGM(page, config, { password: "" });

    await page.waitForTimeout(5000);
    expect(
      await page.locator("#cpr-migration").count(),
      `a second migration dialog appeared when relaunching '${WORLD_ID}'`,
    ).toBe(0);
    const restamped = await page.evaluate(() =>
      game.settings.get(game.system.id, "dataModelVersion"),
    );
    expect(
      restamped,
      `dataModelVersion stamp changed after relaunching '${WORLD_ID}'`,
    ).toBe(String(latestStamp));

    // Collect every top-level document in a single round trip, then check each
    // post-migration shape in Node against the per-script coverage map.
    // Note that IDs are essentially random, so we need to go by names.
    const docs = await page.evaluate(() => ({
      items: game.items.map((i) => i.toObject()),
      actors: game.actors.map((a) => a.toObject()),
    }));

    expect(docs.items.length, "fixture item count").toBe(16);
    expect(docs.actors.length, "fixture actor count").toBe(6);
    const itemById = new Map(docs.items.map((d) => [d._id, d]));
    const actorById = new Map(docs.actors.map((d) => [d._id, d]));
    for (const id of FIXTURE_ACTOR_IDS) {
      expect(actorById.has(id), `fixture actor ${id} is missing`).toBe(true);
    }
    const blackIce = docs.actors.filter(
      (a) => a.type === "blackIce" && a.name === "Black ICE",
    );
    expect(blackIce.length, "system-created Black ICE template actor").toBe(1);

    // Every top-level document carries the numeric migration record written by
    // updateMigrationRecord (previous = the world's pre-migration stamp).
    for (const doc of [...docs.items, ...docs.actors]) {
      expect(
        doc.flags?.[SYSTEM_ID]?._migration,
        `expected ${doc.name} (${doc._id}) to be stamped after migration`,
      ).toEqual(STAMP);
    }

    const cyberdeck = itemById.get(IDS.cyberdeck);
    const stunGun = itemById.get(IDS.stunGun);
    const rubberAmmo = itemById.get(IDS.rubberAmmo);
    const clothingUpgrade = itemById.get(IDS.clothingUpgrade);
    const medtech = itemById.get(IDS.medtechRole);
    const tech = itemById.get(IDS.techRole);
    const v = actorById.get(IDS.v);

    // 035: a weapon created on the actor sheet (no weaponSkill) gets "Handgun".
    expect(stunGun.system.weaponSkill, "035").toBe("Handgun");

    // 036: 'programs' becomes 'program'; the resulting list is flat and exact.
    // Order is not checked: the fork's legacy-installation normalization
    // (legacy-installations.js) renames 'programs' in place before 036 runs, so
    // the list keeps the fixture's order instead of 036's 'program'-first one.
    // Both orders allow the same types.
    const allowedTypes = cyberdeck.system.installedItems.allowedTypes;
    expect(allowedTypes, "036").toHaveLength(2);
    expect(allowedTypes, "036").toEqual(
      expect.arrayContaining(["program", "itemUpgrade"]),
    );

    // 037: upgrades that exist neither on the actor nor in the world are
    // removed from the embedded weapon's installed list.
    const embeddedStunGun = v.items.find((i) => i._id === IDS.stunGun);
    expect(embeddedStunGun, "V must carry an embedded Stun Gun").toBeTruthy();
    expect(embeddedStunGun.system.installedItems.list, "037").toEqual([
      IDS.rubberAmmo,
    ]);

    // 038: the Medtech role's abilities are reconfigured into exactly three
    expect(
      medtech.system.abilities.map((a) => a.name),
      "038",
    ).toEqual(["Medical Tech Skill", "Surgery", "Surgery Skill"]);
    const medtechAbilities = new Map(
      medtech.system.abilities.map((a) => [a.name, a]),
    );
    expect(medtechAbilities.get("Medical Tech Skill"), "038").toMatchObject({
      rank: 3,
      multiplier: 0.5,
      stat: "tech",
      hasRoll: true,
      skill: "--",
    });
    expect(medtechAbilities.get("Surgery Skill"), "038").toMatchObject({
      rank: 4,
      multiplier: 0.25,
      stat: "tech",
      hasRoll: true,
      skill: "--",
    });
    expect(medtechAbilities.get("Surgery"), "038").toMatchObject({
      rank: 2,
      multiplier: 0.5,
      hasRoll: false,
      skill: "--",
      stat: "--",
    });

    // 039: compendium UUIDs for split packs are repointed to the dlc module.
    // The fork's 051 then repoints DLC pack references to the packs bundled in
    // the system, so the end state names cyberpunk-red-core.dlc_upgrades.
    const vNotes = v.system.information.notes;
    expect(vNotes, "039/051").toContain(
      "@UUID[Compendium.cyberpunk-red-core.dlc_upgrades.itemUpgrade.ajAbsPsSmQxsBbKn]",
    );
    expect(vNotes, "039").not.toContain("cyberpunk-red-core.upgrades");
    expect(vNotes, "051").not.toContain("Compendium.cyberpunk-red-dlc.");

    // 040: ammo icons converted from .png to .svg.
    expect(rubberAmmo.img, "040").toBe(
      "systems/cyberpunk-red-core/icons/compendium/ammo/pistolheavy_rubber.svg",
    );

    // 041: the legacy top-level install tree flag is removed and
    // the system-scoped tree is kept with the records.
    expect(cyberdeck.flags.cprInstallTree, "041").toBeUndefined();
    const installTree = cyberdeck.flags[SYSTEM_ID].cprInstallTree;
    expect(installTree.length, "041").toBe(1);
    expect(installTree[0]._id, "041").toBe("NestedUpgrade001");
    expect(installTree[0].flags[SYSTEM_ID]._migration, "041").toEqual(STAMP);
    expect(installTree[0].flags[SYSTEM_ID].cprInstallTree[0]._id, "041").toBe(
      "NestedProgram001",
    );
    expect(installTree[0].flags.cprInstallTree, "041").toBeUndefined();
    expect(installTree[0].flags["-=cprInstallTree"], "041").toBeUndefined();
    expect(
      installTree[0].flags[SYSTEM_ID].cprInstallTree[0].flags[SYSTEM_ID]
        ._migration,
      "041",
    ).toEqual(STAMP);

    // 042: damage-critical backfill - the Stun Gun can never crit, and rubber
    // ammo overrides the loaded weapon to never crit.
    expect(stunGun.system.damageCrit, "042").toEqual({
      threshold: 0,
      count: 0,
      bonus: 5,
    });
    expect(rubberAmmo.system.overrides.crit, "042").toEqual({
      override: true,
      threshold: 0,
      count: 0,
      bonus: 5,
    });

    // 043: loot boxes are hidden from the document browser
    expect(itemById.get(IDS.lootBox).system.ignoredByBrowser, "043").toBe(true);

    // 044: every item's single source becomes a sources array; the old key is
    // deleted and, as a non-nullable optional field, reads back as undefined.
    for (const item of docs.items) {
      expect(item.system.source, `044 ${item.name}`).toBeUndefined();
      expect(Array.isArray(item.system.sources), `044 ${item.name}`).toBe(true);
    }
    expect(cyberdeck.system.sources, "044").toEqual([
      { book: "Core", page: 353 },
    ]);
    expect(itemById.get(IDS.bottoms).system.sources, "044").toEqual([
      { book: "Core", page: 356 },
    ]);
    expect(clothingUpgrade.system.sources, "044").toEqual([
      { book: "NCW", page: 6 },
    ]);

    // 045: cyberweapon icons relinked to the cyberware folder.
    expect(itemById.get(IDS.wolvers).img, "045").toBe(
      "systems/cyberpunk-red-core/icons/compendium/cyberware/wolvers.svg",
    );

    // 046: content moved to the dlc module is relinked
    expect(clothingUpgrade.img, "046").toBe(
      "systems/cyberpunk-red-core/icons/compendium/upgrades/bulletproof_glass.svg",
    );
    // As for 039, the fork's 051 then repoints it to the bundled pack.
    expect(vNotes, "046/051").toContain(
      "@UUID[Compendium.cyberpunk-red-core.dlc_weapons.weapon.BrandedWeapon0]",
    );
    expect(vNotes, "046").not.toContain("core_weapons-branded");

    // 047: roles on the default icon get their unique role icons.
    expect(tech.img, "047").toBe(
      "systems/cyberpunk-red-core/icons/compendium/roles/tech.svg",
    );
    expect(medtech.img, "047").toBe(
      "systems/cyberpunk-red-core/icons/compendium/roles/medtech.svg",
    );

    // 048: misspelled icon paths corrected.
    expect(itemById.get(IDS.metalgear).img, "048").toBe(
      "systems/cyberpunk-red-core/icons/compendium/cyberware/tactile_boost.svg",
    );

    // 049: legacy clothing modifiers are preserved as reference data and
    // converted into a transferring Active Effect.
    expect(
      clothingUpgrade.flags[SYSTEM_ID].legacyClothingModifiers,
      "049",
    ).toEqual({
      cool: {
        isSituational: false,
        onByDefault: false,
        type: "modifier",
        value: 1,
      },
      "Wardrobe & Style": {
        isSituational: true,
        onByDefault: false,
        type: "modifier",
        value: 2,
      },
    });
    expect(clothingUpgrade.system.modifiers.cool, "049").toBeUndefined();
    expect(
      clothingUpgrade.system.modifiers["Wardrobe & Style"],
      "049",
    ).toBeUndefined();

    const upgradeEffects = clothingUpgrade.effects.filter(
      (e) => e.name === "Cold-Weather Jacket Lining",
    );
    expect(
      upgradeEffects.length,
      "049: exactly one effect named after the item",
    ).toBe(1);
    const [effect] = upgradeEffects;
    expect(effect, "049").toMatchObject({ transfer: true, disabled: false });
    // Foundry v14 stores ActiveEffect changes in system.changes, with a string
    // `type` instead of the numeric `mode` (2 = "add") and parsed values. The
    // top-level `changes` is a non-enumerable shim that toObject() drops.
    const changes = (effect.system?.changes ?? []).map(
      ({ key, type, value }) => ({ key, type, value: String(value) }),
    );
    expect(changes, "049").toEqual([
      { key: "system.stats.cool.value", type: "add", value: "1" },
      { key: "bonuses.wardrobeAndStyle", type: "add", value: "2" },
    ]);
    expect(effect.flags[SYSTEM_ID].changes, "049").toEqual({
      cats: { 0: "stat", 1: "skill" },
      situational: {
        0: { isSituational: false, onByDefault: false },
        1: { isSituational: true, onByDefault: false },
      },
    });

    // Negative control: clothing without legacy modifiers is left untouched.
    const bottoms = itemById.get(IDS.bottoms);
    expect(
      bottoms.flags?.[SYSTEM_ID]?.legacyClothingModifiers,
      "049",
    ).toBeUndefined();
    expect(bottoms.effects.length, "049").toBe(0);

    // 050: the Tech role's four Expertise abilities become situational bonuses
    // that grant the seven Maker skills. User-set ranks are preserved and only
    // Field Expertise is on by default.
    const techAbilities = new Map(
      tech.system.abilities.map((a) => [a.name, a]),
    );
    expect(techAbilities.size, "050").toBe(4);
    for (const name of [
      "Field Expertise",
      "Upgrade Expertise",
      "Fabrication Expertise",
      "Invention Expertise",
    ]) {
      const ability = techAbilities.get(name);
      expect(ability, `050: ${name} missing`).toBeTruthy();
      expect(ability, `050: ${name}`).toMatchObject({
        hasRoll: false,
        isSituational: true,
        skill: "--",
        stat: "--",
      });
      expect(
        ability.bonuses.map((b) => b.name).sort(),
        `050: ${name} grants the Maker skills`,
      ).toEqual(MAKER_SKILL_NAMES);
    }
    expect(techAbilities.get("Field Expertise").onByDefault, "050").toBe(true);
    for (const name of [
      "Upgrade Expertise",
      "Fabrication Expertise",
      "Invention Expertise",
    ]) {
      expect(techAbilities.get(name).onByDefault, `050: ${name}`).toBe(false);
    }
    expect(techAbilities.get("Field Expertise").rank, "050").toBe(2);
    expect(techAbilities.get("Upgrade Expertise").rank, "050").toBe(4);
    expect(techAbilities.get("Fabrication Expertise").rank, "050").toBe(3);
    expect(techAbilities.get("Invention Expertise").rank, "050").toBe(1);
  });
});

test.afterAll(async () => {
  const session = readSession();
  if (!session?.worldId) return;
  if (activeWorldId === session.worldId) return;

  const config = resolveHarnessConfig({
    mode: "test",
    dataPathMode: "isolated",
  });
  try {
    await withCleanPage(async (page, context) => {
      if (activeWorldId !== null && activeWorldId !== session.worldId) {
        await joinAsFullGM(page, config, { password: "" });
        await page.evaluate(() => game.shutDown());
        await expectWorldStopped(page, config);
      }
      await launchExistingWorld(page, { config, worldId: session.worldId });
      await joinAsGM(page, config);
      await context.storageState({ path: STORAGE_STATE });
    });
  } catch (error) {
    console.error(
      `[synthetic-migration-coverage] could not restore the ephemeral world ` +
        `session: ${error.message}`,
    );
  }
});
