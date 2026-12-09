import { afterEach, describe, expect, it, vi } from "vitest";

// The devMode.js import in the MigrationRunner chain is aliased to a stub in
// vitest.config.js (the real module is generated into the build output by gulp
// and does not exist in src/).
import MigrationRunner from "../../src/modules/system/migrate/migration.js";

/**
 * Test MigrationRunner's migration-class selection against the real script
 * registry: which scripts run for a given data model stamp. The parse/classify
 * helpers it builds on are covered in data-model-version.test.js; this pins
 * the selection boundary itself (strictly-after the from-version) and the
 * lost-stamp wiring, which otherwise only has end-to-end browser coverage.
 */

const selectedVersions = (runner) =>
  runner.filterMigrationClasses().map((Migration) => Migration.version);

// Point the shim's settings stub at a specific dataModelVersion stamp.
const withStamp = (raw) => {
  vi.spyOn(game.settings, "get").mockImplementation((_system, key) =>
    key === "dataModelVersion" ? raw : false,
  );
};

describe("MigrationRunner.filterMigrationClasses", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete game.actors;
    delete game.items;
  });

  it("selects strictly after the stamped version (38 -> 39..52, never 38)", () => {
    withStamp("38");
    const versions = selectedVersions(new MigrationRunner());
    expect(versions).toEqual([
      39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52,
    ]);
    // The sharp boundary: a `>=` regression would silently pull script 038 in.
    expect(versions).not.toContain(38);
    expect(versions).toContain(39);
  });

  it("selects strictly after the minimum supported version (34 -> 35..52)", () => {
    withStamp("34");
    const versions = selectedVersions(new MigrationRunner());
    expect(versions).toEqual([
      35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52,
    ]);
    expect(versions).not.toContain(34);
    expect(versions).toContain(35);
  });

  it("selects nothing for a world already at the latest version (52)", () => {
    withStamp("52");
    expect(selectedVersions(new MigrationRunner())).toEqual([]);
  });

  it("migrates a lost-stamp world with content from the assumed floor", () => {
    // The shim's settings stub returns false (unparseable) by default: a lost
    // stamp. With content present, classification assumes the floor version.
    game.actors = { size: 1 };
    game.items = { size: 1 };
    const versions = selectedVersions(new MigrationRunner());
    expect(versions).toEqual([
      39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52,
    ]);
  });

  it("selects nothing for a lost-stamp world without content", () => {
    expect(selectedVersions(new MigrationRunner())).toEqual([]);
  });
});

describe("MigrationRunner.recordLatestDataModelVersion", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete game.actors;
    delete game.items;
  });

  it("keeps a new world classified as current after its first document (#40)", async () => {
    // Brand-new world: the "newCprWorld" sentinel and no content yet.
    withStamp("newCprWorld");
    const set = vi.spyOn(game.settings, "set").mockResolvedValue(undefined);
    game.actors = { size: 0 };
    game.items = { size: 0 };
    const runner = new MigrationRunner();
    expect(runner.stampClassification.action).toBe("stamp-latest");

    await runner.recordLatestDataModelVersion();
    expect(set).toHaveBeenCalledWith(
      game.system.id,
      "dataModelVersion",
      String(runner.newDataModelVersion),
    );

    // The GM creates the first Actor in the same session, without a reload.
    game.actors = { size: 1 };
    expect(runner.stampClassification.action).toBe("none");
    expect(runner.needsMigration).toBe(false);
  });
});

describe("MigrationRunner.migrateItemTree", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("skips install-tree children that carry no system data (#53)", async () => {
    // A legacy cprInstallTree child can be a bare reference ({_id, name, type,
    // flags}) without `system`, like the synthetic upgrade fixture's nested
    // upgrade and program under a cyberdeck. Migration 035 reads
    // `doc.system.weaponSkill`, so passing such a child to updateItem throws.
    const seenNames = [];
    const migration = {
      allowedDocTypes: { Item: new Set() },
      updateItem: vi.fn(async (doc) => {
        seenNames.push(doc.name);
        if (doc.system.weaponSkill === undefined) {
          doc.system.weaponSkill = "Handgun";
        }
      }),
    };
    const program = {
      _id: "NestedProgram001",
      name: "Armor (Nested)",
      type: "program",
      system: {},
      flags: { cprInstallTree: [] },
    };
    const upgrade = {
      _id: "NestedUpgrade001",
      name: "Hardened Circuitry",
      type: "itemUpgrade",
      flags: { cprInstallTree: [program] },
    };
    const installedWeapon = {
      _id: "InstalledWeapon1",
      name: "Installed Weapon",
      type: "weapon",
      system: {},
      flags: {},
    };
    const cyberdeck = {
      _id: "AUMkHYqfODTjgtMD",
      name: "Cyberdeck (Excellent)",
      type: "cyberdeck",
      system: {},
      flags: { cprInstallTree: [upgrade, installedWeapon] },
    };

    await new MigrationRunner().migrateItemTree(
      cyberdeck,
      undefined,
      migration,
    );

    // Serialized children with system data are still migrated; bare
    // references are skipped, but their own children are still walked.
    // The program sits under the bare upgrade reference, so reaching it proves
    // skipped entries' install trees are still walked.
    expect(seenNames).toEqual([
      "Cyberdeck (Excellent)",
      "Armor (Nested)",
      "Installed Weapon",
    ]);
    expect(installedWeapon.system.weaponSkill).toBe("Handgun");
    expect(upgrade.system).toBeUndefined();
  });
});
