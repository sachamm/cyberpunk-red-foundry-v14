import fs from "node:fs";
import path from "node:path";
import { chromium, test, expect } from "@playwright/test";
import {
  readSession,
  resolveHarnessConfig,
  STORAGE_STATE,
} from "../../../tools/playwright/config/harness-config.mjs";
import { importWorldArchive } from "../../../tools/playwright/session/archive-import.mjs";
import {
  joinAsFullGM,
  joinAsGM,
  launchExistingWorld,
  resetWorldUserPasswords,
} from "../../../tools/playwright/setup/foundry-setup.mjs";

/**
 * Upgrade-path regression for 0.93.0 upgrades from Foundry v12 worlds. The
 * recommended source release is CPR-C 0.92.4; any world stamped at a data
 * model from 0.92.0 (dm34) to 0.92.4 (dm38) is a supported source. The three
 * fixtures cover a stamped world ("40"), the stored-sentinel lost stamp, and
 * the absent-key lost stamp on a dm37-era world. Each test boots a real
 * community world and drives the full migration UI. It then relaunches the
 * same world and asserts that no second migration is offered.
 *
 * shadowrun-red-little-europe is the third stamp shape: its
 * dataModelVersion key is absent from the settings store entirely, so the
 * registration default ("newCprWorld") applies at runtime exactly as for
 * chromehorizon's stored sentinel. It was created on v0.92.1 (dm37, below
 * the assumed floor); migration 038 is a no-op on its data (no Medtech role
 * item), so the below-floor gap is not observable in this fixture. It is
 * kept untrimmed because it fits under the secure-file cap.
 *
 * Fixtures live in `.playwright/fixtures/` (gitignored); provenance, trim
 * policy, and the fetch recipe are in tests/playwright/fixtures/README.md. A
 * fixture whose zip is missing skips its test instead of failing.
 *
 * IMPORTANT: this spec stops and starts worlds on the shared Foundry instance
 * that globalSetup booted (the ephemeral harness world is active when this
 * file starts). It must leave the ephemeral world active again with a fresh GM
 * session saved (afterAll), or every later spec file hangs at /game.
 *
 * Note that while ANY world is active, Foundry's server redirects
 * GET /setup away from the setup screen. No browser context can reach the
 * setup screen until the active world is stopped. Each test therefore joins
 * whatever world is active as a full GM and calls game.shutDown() before
 * touching the setup screen. All setup/join work happens on pages in fresh
 * browser contexts (withCleanPage) that carry no stored session; the default
 * test page is deliberately never used.
 */

const FIXTURES_DIR = path.resolve(".playwright", "fixtures");

/**
 * Happy path first: hope-reborn carries a real numeric stamp ("40") and
 * migrates cleanly even before the stamp fix. The two lost-stamp regression
 * cases run last, so their pre-fix failures cannot skip the happy path under
 * serial mode: chromehorizon stores the "newCprWorld" sentinel explicitly,
 * while shadowrun-red-little-europe's key is absent from the settings store
 * (the registration default applies at runtime).
 */
const FIXTURES = [
  { file: "hope-reborn-trimmed.zip", worldId: "hope-reborn" },
  { file: "chromehorizon-trimmed.zip", worldId: "chromehorizon" },
  {
    file: "shadowrun-red-little-europe.zip",
    worldId: "shadowrun-red-little-europe",
    from: "v12/0.92.x (lost stamp)",
  },
];

// bump up the test timeout since we're starting/stopping new worlds
test.describe.configure({ mode: "serial", timeout: 900_000 });

let activeWorldId;

test.beforeAll(() => {
  const session = readSession();
  if (!session?.worldId) {
    throw new Error(
      "harness session (session.json) is missing; globalSetup did not run",
    );
  }
  activeWorldId = session.worldId;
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

for (const fixture of FIXTURES) {
  const zipPath = path.join(FIXTURES_DIR, fixture.file);
  const fromLabel = fixture.from ?? "v12/0.92.4";
  const title = `upgrades ${fixture.worldId} from ${fromLabel} to v13/0.93.0`;
  test(title, async () => {
    test.skip(
      !fs.existsSync(zipPath),
      `${fixture.file} is missing from .playwright/fixtures/ - fetch it per tests/playwright/fixtures/README.md`,
    );

    const config = resolveHarnessConfig({
      mode: "test",
      dataPathMode: "isolated",
    });

    await importWorldArchive({
      archivePath: zipPath,
      dataPath: config.dataPath,
      force: true,
    });

    await withCleanPage(async (page) => {
      await stopActiveWorld(page, config);
      activeWorldId = null;

      await resetWorldUserPasswords(page, {
        config,
        worldId: fixture.worldId,
      });

      await launchExistingWorld(page, { config, worldId: fixture.worldId });
      activeWorldId = fixture.worldId;

      await joinAsFullGM(page, config, { password: "" });

      const releaseVersion = await page.evaluate(() => game.release.version);
      expect(
        releaseVersion,
        "this spec requires Foundry v13 (the fixtures are v12 worlds)",
      ).toMatch(/^13\./);

      // The system migration dialog must appear once the world is ready, something
      // is wrong if it does not.
      const confirmButton = page.locator(
        "#cpr-migration .migration-button[data-action='confirmMigration']",
      );
      try {
        await confirmButton.waitFor({ state: "visible", timeout: 120_000 });
      } catch {
        throw new Error(
          `The CPR migration dialog never appeared for '${fixture.worldId}'. ` +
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
        `migration reported an error for '${fixture.worldId}': ${outcome.error}`,
      ).toBeNull();
      expect(
        outcome.successful,
        `MigrationRunner did not report a successful migration for '${fixture.worldId}'`,
      ).toBe(true);
      expect(
        outcome.stamp,
        `dataModelVersion stamp was not written after migrating '${fixture.worldId}'`,
      ).toBe("50");

      await page.evaluate(async () => {
        await game.settings.set(game.system.id, "justMigrated", false);
      });

      await page.evaluate(() => game.shutDown());
      await expectWorldStopped(page, config);
      activeWorldId = null;

      await launchExistingWorld(page, { config, worldId: fixture.worldId });
      activeWorldId = fixture.worldId;
      await joinAsFullGM(page, config, { password: "" });

      await page.waitForTimeout(5000);
      expect(
        await page.locator("#cpr-migration").count(),
        `a second migration dialog appeared when relaunching '${fixture.worldId}'`,
      ).toBe(0);
      const restamped = await page.evaluate(() =>
        game.settings.get(game.system.id, "dataModelVersion"),
      );
      expect(
        restamped,
        `dataModelVersion stamp changed after relaunching '${fixture.worldId}'`,
      ).toBe("50");
    });
  });
}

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
      `[community-world-upgrade] could not restore the ephemeral world ` +
        `session: ${error.message}`,
    );
  }
});
