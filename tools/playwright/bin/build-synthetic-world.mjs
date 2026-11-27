import { ClassicLevel } from "classic-level";
import AdmZip from "adm-zip";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

/*
 * Builds the synthetic migration-coverage world fixture:
 * `.playwright/fixtures/synthetic-migration-coverage.zip`.
 *
 * The world is a minimal, fully bootable Foundry v12 world whose shell claims
 * CPR-C v0.92.4 (the recommended 0.93.0 source release) but whose
 * dataModelVersion stamp is "34" - the minimum supported data model, shipped
 * with 0.92.0. The stamp is deliberately older than the shell so that every
 * migration script after 34 (035-050) has at least one document to act on,
 * including 035-038, which a real 0.92.4 -> 0.93.0 upgrade would never run.
 * The documents are the committed fixture docs from
 * `tests/playwright/fixtures/previous-version-fixtures.json`, already in
 * their pre-migration shapes. The spec
 * `tests/playwright/migrate/synthetic-migration-coverage.spec.mjs` generates
 * the zip in beforeAll, imports it, drives the v12 -> v13 / 0.92.4 -> 0.93.0
 * migration UI, and asserts the version-independent post-shape of every
 * affected document.
 *
 * Unlike the community worlds (which are trimmed real saves hosted as secure
 * files), this fixture is generated on demand from committed source data. Run
 * `npm run build:synthetic-fixture` to inspect the zip by hand.
 */

const FIXTURES_DIR = path.resolve("tests", "playwright", "fixtures");
const SAMPLE_DOCS_PATH = path.join(
  FIXTURES_DIR,
  "previous-version-fixtures.json",
);

const OUT_ZIP_PATH = path.resolve(
  ".playwright",
  "fixtures",
  "synthetic-migration-coverage.zip",
);

const WORLD_ID = "synthetic-migration-coverage";
const SYSTEM_ID = "cyberpunk-red-core";
const CORE_VERSION = "12.343";
const SYSTEM_VERSION = "v0.92.4";
const DATA_MODEL_STAMP = "34";

const GM_ID = "SyntheticGM00000";
const STAMP_DOC_ID = "SyntheticStamp00";

// Here we play some timestamp games so the checksum of the synthetic
// world is only based on the content. This is a rel-eng thing about
// reproducibility; without it, the checksum would be different with
// each build.
const FIXED_TIME = Date.parse("2026-09-15T12:00:00Z");
const ZIP_ENTRY_TIME = new Date(2026, 8, 15, 12, 0, 0);

// Every store a v12 world has, only four of them carry documents here.
const STORES = [
  "actors",
  "cards",
  "combats",
  "fog",
  "folders",
  "items",
  "journal",
  "macros",
  "messages",
  "playlists",
  "scenes",
  "settings",
  "tables",
  "users",
];

/**
 * Builds the synthetic world zip from the committed fixture docs.
 *
 * @param {{sampleDocsPath?: string, outZipPath?: string}} [options]
 *   - `sampleDocsPath`: input JSON (default SAMPLE_DOCS_PATH)
 *   - `outZipPath`: output zip (default OUT_ZIP_PATH); parent directories are
 *     created if missing
 * @returns {Promise<{outZipPath: string, actorCount: number, itemCount: number, embeddedItemCount: number}>}
 */
export async function buildSyntheticWorld({
  sampleDocsPath = SAMPLE_DOCS_PATH,
  outZipPath = OUT_ZIP_PATH,
} = {}) {
  const fixture = JSON.parse(fs.readFileSync(sampleDocsPath, "utf8"));
  const items = Object.values(fixture.Item);
  const actors = Object.values(fixture.Actor);

  for (const doc of [...items, ...actors]) applyDocScaffolding(doc);

  const embeddedItems = extractEmbeddedItems(actors);

  const worldDir = fs.mkdtempSync(path.join(os.tmpdir(), "synthetic-world-"));
  try {
    writeWorldJson(worldDir);
    await writeStores(worldDir, {
      actors: [...actors, ...embeddedItems],
      items,
      users: [buildGmUser()],
      settings: [buildStampSetting()],
    });

    // LevelDB's info log (LOG) embeds wall-clock timestamps and thread ids.
    // We drop it so rebuilds are byte-identical. Foundry recreates it on boot.
    for (const store of STORES) {
      const infoLog = path.join(worldDir, "data", store, "LOG");
      if (fs.existsSync(infoLog)) fs.rmSync(infoLog);
    }

    const zip = new AdmZip();
    addDirectoryToZip(zip, worldDir, WORLD_ID);
    fs.mkdirSync(path.dirname(outZipPath), { recursive: true });
    zip.writeZip(outZipPath);

    return {
      outZipPath,
      actorCount: actors.length,
      itemCount: items.length,
      embeddedItemCount: embeddedItems.length,
    };
  } finally {
    fs.rmSync(worldDir, { recursive: true, force: true });
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const result = await buildSyntheticWorld();
  console.log(
    `Wrote ${result.outZipPath} (${fs.statSync(result.outZipPath).size} bytes) ` +
      `with ${result.actorCount} actor(s), ${result.itemCount} item(s), ` +
      `${result.embeddedItemCount} embedded item record(s), 1 user, 1 setting.`,
  );
}

/**
 * Adds the v12 document fields the fixture docs lack (`_stats`, `sort`,
 * `ownership`, `folder`) so Foundry loads them as ordinary world documents.
 *
 * @param {Object} doc - a top-level actor or item doc (mutated)
 */
function applyDocScaffolding(doc) {
  doc.folder = null;
  doc.sort = 100000;
  doc.ownership = { default: 0 };
  doc._stats = statsBlock();
}

/**
 * The deterministic `_stats` provenance block every v12 document carries.
 * Note the timestamps are fixed-in-time here.
 *
 * @returns {Object}
 */
function statsBlock() {
  return {
    compendiumSource: null,
    duplicateSource: null,
    coreVersion: CORE_VERSION,
    systemId: SYSTEM_ID,
    systemVersion: SYSTEM_VERSION,
    createdTime: FIXED_TIME,
    modifiedTime: FIXED_TIME,
    lastModifiedBy: GM_ID,
  };
}

/**
 * The single full-GM user; `joinAsFullGM` orders the "Gamemaster" label first.
 * The password/salt placeholders are deterministic and are blanked by
 * resetWorldUserPasswords before the spec joins.
 *
 * @returns {Object} the user doc
 */
function buildGmUser() {
  return {
    name: "Gamemaster",
    role: 4,
    _id: GM_ID,
    password: "0".repeat(128),
    passwordSalt: "0".repeat(64),
    character: null,
    color: "#ffffff",
    pronouns: "",
    hotbar: {},
    permissions: {},
    flags: {},
    _stats: statsBlock(),
    avatar: null,
  };
}

/**
 * The dataModelVersion setting: the stamp that makes migrations 035-050 run.
 *
 * @returns {Object} the settings doc
 */
function buildStampSetting() {
  return {
    key: `${SYSTEM_ID}.dataModelVersion`,
    value: DATA_MODEL_STAMP,
    _id: STAMP_DOC_ID,
    _stats: statsBlock(),
  };
}

/**
 * Writes world.json for a v12 world on the supported upgrade path.
 *
 * @param {string} worldDir - the world directory to write into
 */
function writeWorldJson(worldDir) {
  const world = {
    title: "Synthetic Migration Coverage",
    id: WORLD_ID,
    system: SYSTEM_ID,
    background: "",
    joinTheme: "default",
    coreVersion: CORE_VERSION,
    compatibility: { minimum: "12", verified: CORE_VERSION },
    systemVersion: SYSTEM_VERSION,
    lastPlayed: "",
    playtime: 0,
    description:
      "Synthetic world covering every migration after data model 34.",
    resetKeys: false,
  };
  fs.writeFileSync(
    path.join(worldDir, "world.json"),
    `${JSON.stringify(world, null, 2)}\n`,
  );
}

/**
 * Rewrites each actor's inline embedded items into the sublevel storage
 * format Foundry v12/v13 expects.
 *
 * @param {Object[]} actors - the actor docs (mutated)
 * @returns {{key: string, doc: Object}[]} one record per embedded item
 */
function extractEmbeddedItems(actors) {
  const records = [];
  for (const actor of actors) {
    if (!actor.items?.length) continue;
    actor.items = actor.items.map((item) => {
      records.push({
        key: `!actors.items!${actor._id}.${item._id}`,
        doc: item,
      });
      return item._id;
    });
  }
  return records;
}

/**
 * Writes each store as a LevelDB under `data/<store>`.
 *   Top-level documents are keyed `!<store>!<id>`
 *   Embedded items arrive as `{key, doc}` records that already carry their
 *     sublevel key (see extractEmbeddedItems).
 *
 * @param {string} worldDir - the world directory to write into
 * @param {Object<string, Object[]>} docsByStore - store name -> top-level docs and/or embedded records
 * @returns {Promise<void>}
 */
async function writeStores(worldDir, docsByStore) {
  for (const store of STORES) {
    const dir = path.join(worldDir, "data", store);
    fs.mkdirSync(dir, { recursive: true });
    const db = new ClassicLevel(dir);
    try {
      const entries = docsByStore[store] ?? [];
      for (const entry of entries) {
        const key = entry.doc ? entry.key : `!${store}!${entry._id}`;
        await db.put(key, JSON.stringify(entry.doc ?? entry));
      }
      if (!entries.length) {
        const sentinel = `!${store}!__empty__`;
        await db.put(sentinel, "{}");
        await db.del(sentinel);
      }
    } finally {
      await db.close();
    }
  }
}

/**
 * Adds every file under `dir` to the zip under `<prefix>/<relative path>`.
 *
 * @param {AdmZip} zip - the zip being built
 * @param {string} dir - the directory to add
 * @param {string} prefix - the top-level folder name inside the zip
 */
function addDirectoryToZip(zip, dir, prefix) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const zipName = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) addDirectoryToZip(zip, full, zipName);
    else {
      const fileEntry = zip.addFile(zipName, fs.readFileSync(full));
      fileEntry.header.time = ZIP_ENTRY_TIME;
    }
  }
}
