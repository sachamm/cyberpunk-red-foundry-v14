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
 * Synthetic upgrade-path coverage for every migration script in the range a
 * supported 0.93.0 upgrade can run: Foundry v12 + CPR-C 0.92.4 -> Foundry v13
 * + CPR-C 0.93.0. The world below is stamped at dataModelVersion "34", so a
 * single migration pass runs scripts 035-050 - the full range, including
 * 035-037, which the lost-stamp assume-floor path (floor 38) never reaches.
 * The world carries at least one impacted object per script; the per-script
 * coverage map is asserted below and documented in
 * tests/playwright/fixtures/README.md.
 *
 * Unlike the community worlds in .playwright/fixtures/ (trimmed real saves
 * hosted as secure files), this zip is generated on demand by
 * tools/playwright/bin/build-synthetic-world.mjs from committed source data,
 * so nothing world-shaped is committed and CI needs no secure-file fetch:
 * beforeAll builds it into .playwright/fixtures/ (gitignored; a failed build
 * fails this spec loudly), and cprc-cicd publishes the generated zip as a
 * test-browser artifact. The base documents are community-contributed
 * samples (tests/playwright/fixtures/previous-version-fixtures.json), and
 * the cyberdeck install-tree shape extends the sample with a nested
 * cprInstallTree to exercise migration 041 (variant used in MR !1741).
 *
 * Assertions are deliberately version-independent: where a post-shape differs
 * between the dev branch and MR !1741 (036's nested-vs-flat allowedTypes,
 * 041's leftover "-=" marker keys), only what holds for both is asserted.
 * Objects that may receive data-model defaults on load are checked with
 * toMatchObject; scalars and flags (unstructured, no injection) exactly.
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
// Generated on demand into the gitignored .playwright/ directory (the same
// one CI's fetch-secure-files.mjs drops the community zips into); cprc-cicd
// publishes it as a test-browser artifact.
const ZIP_PATH = path.resolve(".playwright", "fixtures", `${WORLD_ID}.zip`);

/** Every top-level document is stamped with this record after migration. */
const STAMP = { previous: 34, current: 50 };

/** Deterministic fixture ids (see tools/playwright/bin/build-synthetic-world.mjs). */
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

  // Generate the fixture world from the committed sample docs. There is no
  // committed zip to fall back to, so a build failure fails this spec loudly.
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

/*
 * Probe the server directly: while a world is active, GET /setup redirects to
 * /join (this bare request carries no session cookie); without an active
 * world it reaches the setup screen or its admin gate.
 */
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

test("upgrades synthetic-migration-coverage from dm34/0.92.4 to dm50/0.93.0", async () => {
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

    const releaseVersion = await page.evaluate(() => game.release.version);
    expect(
      releaseVersion,
      "this spec requires Foundry v13 (the fixture is a v12 world)",
    ).toMatch(/^13\./);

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
    ).toBe("50");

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
    ).toBe("50");

    // Collect every top-level document in a single round trip, then check each
    // post-migration shape in Node against the per-script coverage map.
    const docs = await page.evaluate(() => ({
      items: game.items.map((i) => i.toObject()),
      actors: game.actors.map((a) => a.toObject()),
    }));

    expect(docs.items.length, "fixture item count").toBe(16);
    // Six actors: the five fixture documents plus the Black ICE template
    // actor the system auto-creates on first launch (create-black-ice-actor.js).
    // Its _id is random, so identify it by type and name.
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

    // 036: 'programs' becomes 'program'. The dev branch produces a nested
    // array while MR !1741 flattens it, so assert on the flattened set.
    const allowedTypes = cyberdeck.system.installedItems.allowedTypes.flat();
    expect(allowedTypes, "036").toContain("program");
    expect(allowedTypes, "036").toContain("itemUpgrade");
    expect(allowedTypes, "036").not.toContain("programs");

    // 037: upgrades that exist neither on the actor nor in the world are
    // removed from the embedded weapon's installed list.
    const embeddedStunGun = v.items.find((i) => i._id === IDS.stunGun);
    expect(embeddedStunGun, "V must carry an embedded Stun Gun").toBeTruthy();
    expect(embeddedStunGun.system.installedItems.list, "037").toEqual([
      IDS.rubberAmmo,
    ]);

    // 038: the Medtech role's abilities are reconfigured into exactly three.
    // RoleDataModel.migrateData sorts role abilities by name (a behaviour
    // predating 0.92.4), so the derived "Surgery" lands between the two
    // renamed abilities rather than last, as the migration script appends it.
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
    const vNotes = v.system.information.notes;
    expect(vNotes, "039").toContain(
      "@UUID[Compendium.cyberpunk-red-dlc.dlc_upgrades.itemUpgrade.ajAbsPsSmQxsBbKn]",
    );
    expect(vNotes, "039").not.toContain("cyberpunk-red-core.upgrades");

    // 040: ammo icons converted from .png to .svg.
    expect(rubberAmmo.img, "040").toBe(
      "systems/cyberpunk-red-core/icons/compendium/ammo/pistolheavy_rubber.svg",
    );

    // 041: the legacy top-level install tree flag is removed; the system-
    // scoped tree is kept and each entry receives the migration record. The
    // nested program is asserted through the system-scoped copy, which 041
    // never touches (leftover "-=" markers on other copies are version-
    // dependent and deliberately not asserted).
    expect(cyberdeck.flags.cprInstallTree, "041").toBeUndefined();
    const installTree = cyberdeck.flags[SYSTEM_ID].cprInstallTree;
    expect(installTree.length, "041").toBe(1);
    expect(installTree[0]._id, "041").toBe("NestedUpgrade001");
    expect(installTree[0].flags[SYSTEM_ID]._migration, "041").toEqual(STAMP);
    expect(installTree[0].flags[SYSTEM_ID].cprInstallTree[0]._id, "041").toBe(
      "NestedProgram001",
    );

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

    // 043: loot boxes are hidden from the document browser.
    expect(itemById.get(IDS.lootBox).system.ignoredByBrowser, "043").toBe(true);

    // 044: every item's single source becomes a sources array. The raw
    // record no longer carries a `system.source` key, but the deprecated
    // field is still declared in the common schema (nullable SchemaField),
    // so v13's schema cleaning re-injects it as null at every document
    // construction - assert that, not absence.
    for (const item of docs.items) {
      expect(item.system.source, `044 ${item.name}`).toBeNull();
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

    // 046: content moved to the dlc module is relinked - both image paths and
    // branded-weapon compendium UUIDs.
    expect(clothingUpgrade.img, "046").toBe(
      "systems/cyberpunk-red-core/icons/compendium/upgrades/bulletproof_glass.svg",
    );
    expect(vNotes, "046").toContain(
      "@UUID[Compendium.cyberpunk-red-dlc.dlc_weapons.weapon.BrandedWeapon0]",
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
    // converted into a transferring Active Effect (ADD mode).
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
    expect(effect.changes, "049").toEqual([
      { key: "system.stats.cool.value", mode: 2, value: "1" },
      { key: "bonuses.wardrobeAndStyle", mode: 2, value: "2" },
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
    // that grant the seven Maker skills; user-set ranks are preserved and only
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
