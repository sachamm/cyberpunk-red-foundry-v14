/** Only remap collections that the installed system actually bundles. */
export function getBundledDlcPackNames(packs) {
  return Array.from(packs)
    .filter((pack) => /(?:^|\/)dlc\/(?:legacy\/)?packs\//.test(pack.path))
    .map((pack) => pack.name);
}

/**
 * Repoint references in existing documents, without importing, replacing, or
 * deduplicating any documents. Preserve all IDs and non-reference fields.
 * @param {object} data
 * @param {string[]} packNames
 * @returns {boolean} Whether a reference changed
 */
export function relinkBundledDlcContent(data, packNames) {
  if (!packNames.length) return false;
  const names = packNames.map((name) =>
    name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  const collections = new RegExp(
    `(?<![\\w-])cyberpunk-red-dlc\\.(${names.join("|")})(?![\\w-])`,
    "g",
  );
  let changed = false;
  function visit(value) {
    if (typeof value === "string") {
      const result = value
        .replaceAll(
          "modules/cyberpunk-red-dlc/",
          "systems/cyberpunk-red-core/dlc/",
        )
        .replace(collections, "cyberpunk-red-core.$1");
      if (result !== value) changed = true;
      return result;
    }
    if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value))
        value[key] = visit(child);
    }
    return value;
  }
  visit(data);
  return changed;
}
