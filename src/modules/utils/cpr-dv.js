/**
 * DV table resolution and weapon/Autofire enumeration adapted from Diwako's
 * CPRED Additions, scripts/dvDisplay.js and scripts/utils.js at
 * 59eea7a464ead79a308dadb11957874ba29c3326.
 * Copyright (c) 2023 diwako. MIT; see LICENSES/diwako-cpred-additions-MIT.txt.
 * Adapted to current weapon getters, v14 table results, and shared ruler lookup.
 */
const tableCache = new Map();

export function clearDvTableCache() {
  tableCache.clear();
}

/** Use the ruler's displayed precision, rounding fractional metres up into a band. */
export function getRangeDv(ranges, distance) {
  if (!Number.isFinite(distance) || distance < 0) return null;
  const roll = Math.ceil(Math.round(distance * 100) / 100);
  for (const [range, value] of Object.entries(ranges)) {
    const [start, end] = range.split("_").map(Number);
    if (roll >= start && roll <= end) {
      const dv = typeof value === "object" ? value?.description : value;
      return Number.isFinite(Number(dv)) && Number(dv) > 0 ? String(dv) : null;
    }
  }
  return null;
}

function tableRanges(table) {
  return Object.fromEntries(
    table.results
      .filter((result) => result.type === "text")
      .map((result) => [result.range.join("_"), result.description]),
  );
}

/** Imported custom tables take precedence over the configured DV compendium. */
export async function getDvRanges(name) {
  const worldTable = game.tables.getName(name);
  if (worldTable) {
    return worldTable.testUserPermission(game.user, "OBSERVER")
      ? tableRanges(worldTable)
      : null;
  }
  const compendium = game.settings.get(game.system.id, "dvRollTableCompendium");
  const key = `${compendium}:${name}`;
  if (!tableCache.has(key)) {
    tableCache.set(
      key,
      (async () => {
        const pack =
          game.packs.get(compendium) ??
          game.packs.get(`${game.system.id}.internal_dv-tables`);
        if (!pack) return null;
        const index = await pack.getIndex();
        const entry = index.find((table) => table.name === name);
        if (!entry) return null;
        const table = await pack.getDocument(entry._id);
        return table ? tableRanges(table) : null;
      })(),
    );
  }
  try {
    return await tableCache.get(key);
  } catch {
    // Inaccessible/deleted packs must not leave a rejected promise cached.
    tableCache.delete(key);
    return null;
  }
}

/** The current schema already resolves equipped weapons, cyberware, and attachments. */
export async function getWeaponDvs(actor, distance) {
  const weapons = new Map(
    (actor.system.weapons?.equipped ?? []).map((item) => [item.id, item]),
  );
  const requests = [];
  for (const item of weapons.values()) {
    if (!item.system.isRanged || !item.system.dvTable) continue;
    requests.push({
      name: item.name,
      table: item.system.dvTable,
      autofire: false,
    });
    if (item.system.fireModes?.autoFire > 0) {
      requests.push({
        name: item.name,
        table: `${item.system.dvTable} (Autofire)`,
        autofire: true,
      });
    }
  }
  return Promise.all(
    requests.map(async (request) => {
      const ranges = await getDvRanges(request.table);
      return {
        ...request,
        dv: ranges ? getRangeDv(ranges, distance) : null,
        unavailable: ranges === null,
      };
    }),
  );
}

/** Match the scene ruler's distance metric, including elevation, without terrain cost. */
export function getRangedDistance(source, target) {
  return canvas.grid.measurePath([
    { ...source.center, elevation: source.document.elevation },
    { ...target.center, elevation: target.document.elevation },
  ]).distance;
}
