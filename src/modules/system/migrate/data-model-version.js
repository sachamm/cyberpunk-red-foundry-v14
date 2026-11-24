/**
 * Pure helpers for parsing and classifying a world's data model version stamp.
 *
 * The `dataModelVersion` world setting records which data model a world's
 * data was last migrated to. A brand-new world stores the "newCprWorld"
 * value, and a world whose migration was interrupted may have lost its
 * stamp entirely. Comparing such values numerically yields NaN, which made
 * `needsMigration` false and silently skipped every migration forever.
 * We detect that now and MigrationRunner calls these with its own version
 * constants.
 */

/**
 * Parse a raw data model version value into a non-negative integer.
 *
 * Accepts the numeric strings Foundry settings store (e.g. "40") and plain
 * non-negative integers. Returns null for missing values, the
 * "newCprWorld" sentinel, and anything else unparseable.
 *
 * @param {unknown} raw - the raw setting value
 * @returns {number|null} the parsed version, or null when unusable
 */
export function parseDataModelVersion(raw) {
  if (typeof raw === "number") {
    return Number.isInteger(raw) && raw >= 0 ? raw : null;
  }
  if (typeof raw !== "string") return null;

  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  return parseInt(trimmed, 10);
}

/**
 * Classify a world's data model version stamp into the action the migration
 * runner should take.
 *
 * @param {Object} options
 * @param {number|null} options.version - parsed stamp; null when missing or lost
 * @param {number} options.actorCount - number of world actors currently loaded
 * @param {number} options.itemCount - number of world items currently loaded
 * @param {number} options.latestVersion - the data model we migrate to
 * @param {number} options.minimumVersion - oldest data model accepted as a migration source
 * @param {number} options.assumedFloorVersion - version assumed for lost-stamp worlds with content
 * @returns {{action: "stamp-latest"} | {action: "assume-floor", fromVersion: number} | {action: "none"} | {action: "below-minimum", version: number} | {action: "migrate", fromVersion: number}}
 */
export function classifyMigration({
  version,
  actorCount,
  itemCount,
  latestVersion,
  minimumVersion,
  assumedFloorVersion,
}) {
  if (version === null) {
    if (actorCount + itemCount === 0) return { action: "stamp-latest" };
    return { action: "assume-floor", fromVersion: assumedFloorVersion };
  }

  if (version < minimumVersion) return { action: "below-minimum", version };
  if (version >= latestVersion) return { action: "none" };
  return { action: "migrate", fromVersion: version };
}
