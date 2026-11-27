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
 * The world is a minimal, fully bootable Foundry v12 / CPR-C v0.92.4 world
 * (dataModelVersion stamp "34") whose documents are the community sample docs
 * from `tests/playwright/fixtures/previous-version-fixtures.json` reshaped so
 * that every migration script after 38 (035-050) has at least one document to
 * act on. The spec
 * `tests/playwright/migrate/synthetic-migration-coverage.spec.mjs` generates
 * the zip in beforeAll, imports it, drives the v12 -> v13 / 0.92.4 -> 0.93.0
 * migration UI, and asserts the version-independent post-shape of every
 * affected document.
 *
 * Unlike the community worlds (which are trimmed real saves hosted as secure
 * files), this fixture is generated on demand from committed source data: no
 * world-shaped artifact is committed, `.playwright/` is gitignored, and CI
 * publishes the generated zip as a test-browser artifact via cprc-cicd. Run
 * `npm run build:synthetic-fixture` to inspect the zip by hand.
 */

const FIXTURES_DIR = path.resolve("tests", "playwright", "fixtures");
const SAMPLE_DOCS_PATH = path.join(
  FIXTURES_DIR,
  "previous-version-fixtures.json",
);
// Generated output: never committed (.playwright/ is gitignored), and the
// same directory CI's fetch-secure-files.mjs drops the community zips into.
const OUT_ZIP_PATH = path.resolve(
  ".playwright",
  "fixtures",
  "synthetic-migration-coverage.zip",
);

const WORLD_ID = "synthetic-migration-coverage";
const SYSTEM_ID = "cyberpunk-red-core";
const CORE_VERSION = "12.343";
const SYSTEM_VERSION = "v0.92.4";
// The stamp the world carries on disk: the minimum supported data model, so
// migrations 035-050 all run (34 is #MINIMUM_VERSION.dataModel in migration.js).
const DATA_MODEL_STAMP = "34";

const GM_ID = "SyntheticGM00000";
const STAMP_DOC_ID = "SyntheticStamp00";

// Fixed timestamp so the generated _stats blocks are stable across rebuilds.
const FIXED_TIME = Date.parse("2026-09-15T12:00:00Z");
// adm-zip stamps new entries with the build machine's current time; pin every
// entry to a fixed instant so the archive bytes do not depend on when (or in
// which timezone) the zip is built. Local components, because adm-zip packs
// header.time through the Date's local getters.
const ZIP_ENTRY_TIME = new Date(2026, 8, 15, 12, 0, 0);

// Pre-shape document ids (none of these exist in the sample docs).
const MEDTECH_ROLE_ID = "MedtechRole00000";
const DANGLING_UPGRADE_ID = "DanglingUpgrade0";
const BRANDED_WEAPON_LINK_ID = "BrandedWeapon0";

// Every store a v12 world has; only four of them carry documents here.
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
 * Builds the synthetic world zip from the committed sample docs.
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

  applyPreShapes(items, actors);
  sanitizeLegacyItemReferences(items, actors);
  for (const doc of [...items, ...actors]) applyDocScaffolding(doc);

  const medtechRole = buildMedtechRole(findItem(items, "role", "Tech"));
  items.push(medtechRole);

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

    // LevelDB's info log (LOG) embeds wall-clock timestamps and thread ids;
    // drop it so rebuilds are byte-identical. Foundry recreates it on boot.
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

// Direct-execution guard: `npm run build:synthetic-fixture` runs this file as
// a CLI; imports (the spec) only call buildSyntheticWorld.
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
 * Adds the v12 document fields the sample docs lack (`_stats`, `sort`,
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
 * Finds a top-level item doc by type (and optionally _id or name).
 *
 * @param {Object[]} items - the item docs
 * @param {string} type - the item type to find
 * @param {string} [match] - optional exact _id or name match
 * @returns {Object} the doc, or throws
 */
function findItem(items, type, match) {
  const doc = items.find(
    (item) =>
      item.type === type &&
      (match ? item._id === match || item.name === match : true),
  );
  if (!doc)
    throw new Error(
      `Sample docs are missing a ${type} item${match ? ` '${match}'` : ""}.`,
    );
  return doc;
}

/**
 * Applies the per-migration pre-shapes to the sample docs (in place). Each
 * shape is chosen so the migration's observable post-shape does not depend on
 * which side of !1741 the system build is on.
 *
 * @param {Object[]} items - the item docs (mutated)
 * @param {Object[]} actors - the actor docs (mutated)
 */
function applyPreShapes(items, actors) {
  // 035: a weapon with no weaponSkill gets "Handgun". The top-level Stun Gun
  // loses its skill; the embedded copy keeps it (it is 037's target instead).
  delete findItem(items, "weapon").system.weaponSkill;

  const v = actors.find((actor) => actor.type === "character");
  if (!v) throw new Error("Sample docs are missing the character actor.");

  // 037: an embedded weapon whose installedItems list names an item that
  // exists in the inventory (the rubber ammo) plus one dangling id.
  const embeddedStunGun = v.items.find(
    (item) => item.type === "weapon" && item._id === "yJ8sMz4BMgQ7ZH3K",
  );
  if (!embeddedStunGun)
    throw new Error("The character actor is missing its embedded Stun Gun.");
  embeddedStunGun.system.installedItems.list = [
    "WOJD6hQVUVEK8AsJ",
    DANGLING_UPGRADE_ID,
  ];

  // 039 + 046: notes carrying one UUID that 039's PACK_MAP rewrites (the
  // community itemUpgrade id, which maps to dlc_upgrades) and one pack name
  // only 046 knows (core_weapons-branded -> dlc_weapons).
  v.system.information.notes =
    `@UUID[Compendium.${SYSTEM_ID}.upgrades.itemUpgrade.ajAbsPsSmQxsBbKn] ` +
    `@UUID[Compendium.${SYSTEM_ID}.core_weapons-branded.weapon.${BRANDED_WEAPON_LINK_ID}]`;

  // 048: the misspelled tactile boot icon (verified absent from the 039/046
  // IMG_MAPs, so only 048 rewrites it).
  findItem(items, "armor").img =
    "systems/cyberpunk-red-core/icons/compendium/cyberware/tactile_boot.svg";

  // 041: the nested install tree in both flag locations, as found in real
  // post-0.92.x worlds (the shape MR !1741's fixture exercised).
  const cyberdeck = findItem(items, "cyberdeck");
  const treeEntry = buildInstallTreeEntry();
  cyberdeck.flags.cprInstallTree = [structuredClone(treeEntry)];
  cyberdeck.flags[SYSTEM_ID].cprInstallTree = [structuredClone(treeEntry)];
}

/**
 * Rewrites legacy "Collection.id" references in installedItems lists into
 * plain 16-character ids. Old worlds stored these as dotted paths (e.g.
 * "Item.yommG7jwlXzoyf8Z"); Foundry v13 validates list entries with
 * isValidId and silently drops any document that fails, so each reference is
 * reduced to its final id segment and duplicates are removed.
 *
 * @param {Object[]} items - the item docs (mutated)
 * @param {Object[]} actors - the actor docs (mutated, embedded items included)
 */
function sanitizeLegacyItemReferences(items, actors) {
  const docs = [...items, ...actors];
  for (const actor of actors) docs.push(...actor.items);
  for (const doc of docs) {
    const list = doc.system?.installedItems?.list;
    if (!Array.isArray(list)) continue;
    doc.system.installedItems.list = [
      ...new Set(list.map((id) => String(id).split(".").pop())),
    ];
  }
}

/**
 * The one nested install-tree entry: an itemUpgrade whose flags carry both a
 * top-level cprInstallTree and a systemId copy, each holding one program. Both
 * entries are pre-stamped {current: 34, previous: "33"} like docs saved just
 * after data model 34 landed.
 *
 * @returns {Object} a fresh tree entry (cloned by the caller)
 */
function buildInstallTreeEntry() {
  const nestedProgram = () => ({
    _id: "NestedProgram001",
    name: "Armor (Nested)",
    type: "program",
    flags: {
      cprInstallTree: [],
      [SYSTEM_ID]: { _migration: { current: 34, previous: "33" } },
    },
  });
  return {
    _id: "NestedUpgrade001",
    name: "Hardened Circuitry",
    type: "itemUpgrade",
    flags: {
      cprInstallTree: [nestedProgram()],
      [SYSTEM_ID]: {
        _migration: { current: 34, previous: "33" },
        cprInstallTree: [nestedProgram()],
      },
    },
  };
}

/**
 * Builds the Medtech role item for migration 038: a clone of the Tech role
 * whose abilities are exactly the two names 038 rewrites (any other ability
 * name would come back from 038 without a `name`). Rank 4 on Surgery makes
 * 038's derived "Surgery" ability rank 2.
 *
 * @param {Object} techRole - the sample Tech role doc
 * @returns {Object} the new Medtech role doc
 */
function buildMedtechRole(techRole) {
  const medtech = structuredClone(techRole);
  medtech._id = MEDTECH_ROLE_ID;
  medtech.name = "Medtech";
  medtech.system.abilities = [
    abilityTemplate("Medical Tech", 3),
    abilityTemplate("Surgery", 4),
  ];
  return medtech;
}

/**
 * One old-style varying-skill role ability (the pre-050 signature).
 *
 * @param {string} name - the ability name
 * @param {number} rank - the ability rank
 * @returns {Object}
 */
function abilityTemplate(name, rank) {
  return {
    bonusRatio: 1,
    bonuses: [],
    hasRoll: true,
    isSituational: false,
    multiplier: 0.5,
    name,
    onByDefault: false,
    rank,
    skill: "varying",
    stat: "tech",
    universalBonuses: [],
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
 * format Foundry v12/v13 expects: the actor record keeps an array of item
 * ids, and each embedded item is stored as its own record in the actors
 * database under the `actors.items` sublevel. expandEmbedded looks children
 * up by `!actors.items!<actorId>.<itemId>`; inline objects are silently
 * dropped at load ("... were undefined and not retrieved from the
 * actors.items sublevel"), which would also defeat every migration that acts
 * on embedded items (037, 042).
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
 * Writes each store as a LevelDB under `data/<store>`. Top-level documents
 * are keyed `!<store>!<id>`; embedded items arrive as `{key, doc}` records
 * that already carry their sublevel key (see extractEmbeddedItems). Stores
 * without documents get a put-then-delete sentinel: closing a never-written
 * store leaves no files behind, and Foundry expects every collection
 * directory to exist as a valid (possibly empty) LevelDB.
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
 * adm-zip sorts entries by name when writing, so the archive bytes depend on
 * entry names and content only - except timestamps, which are pinned to
 * ZIP_ENTRY_TIME per entry.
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
