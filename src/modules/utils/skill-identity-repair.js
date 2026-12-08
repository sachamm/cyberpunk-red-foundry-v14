import { CORE_SKILLS } from "./skill-identity.js";

export const SYSTEM_ID = "cyberpunk-red-core";
export const INTERNAL_SKILLS_PACK = `${SYSTEM_ID}.internal_skills`;
export const CONFIRMATION_FLAG = "coreSkillIdentityConfirmation";
export const GM_REPAIR_SOURCE = "gm-repair";

const INTERNAL_SKILL_UUID_RE =
  /^Compendium\.cyberpunk-red-core\.internal_skills\.(?:Item\.)?([A-Za-z0-9]{16})$/;

/**
 * Return built-in core skills sorted alphabetically for GM selection UI.
 * Localized display names are shown alongside the canonical English name when
 * available, purely as a search/selection aid.
 *
 * @param {(key: string) => string} [localize]
 * @returns {Array<{id: string, name: string, key: string, localizedName: string, label: string}>}
 */
export function getCoreSkillChoices(localize) {
  return Object.entries(CORE_SKILLS)
    .map(([id, entry]) => {
      const i18nKey = `CPR.global.itemType.skill.${entry.key}`;
      const localized =
        typeof localize === "function" ? localize(i18nKey) : i18nKey;
      const localizedName =
        localized && localized !== i18nKey ? localized : entry.name;
      const label =
        localizedName !== entry.name
          ? `${entry.name} (${localizedName})`
          : entry.name;
      return {
        id,
        name: entry.name,
        key: entry.key,
        localizedName,
        label,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function normalizeName(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/**
 * Compute non-binding search hints from stored or translated names.
 * Matches may assist GM search/review, but NEVER authorize automatic repair.
 *
 * @param {object} skill
 * @param {Array<{id: string, name: string, localizedName: string}>} choices
 * @returns {Array<{id: string, name: string, matchedOn: string}>}
 */
function findSearchSuggestions(skill, choices) {
  const storedName = normalizeName(skill?.name);
  const babeleOriginal = normalizeName(skill?.flags?.babele?.originalName);
  const suggestions = [];
  const seen = new Set();

  for (const choice of choices) {
    const english = normalizeName(choice.name);
    const localized = normalizeName(choice.localizedName);
    let matchedOn = null;
    if (babeleOriginal && babeleOriginal === english) {
      matchedOn = "babeleOriginalName";
    } else if (storedName && storedName === english) {
      matchedOn = "name";
    } else if (
      storedName &&
      localized !== english &&
      storedName === localized
    ) {
      matchedOn = "localizedName";
    }
    if (matchedOn && !seen.has(choice.id)) {
      seen.add(choice.id);
      suggestions.push({ id: choice.id, name: choice.name, matchedOn });
    }
  }
  return suggestions;
}

/**
 * Build a stable unique key for an audited skill record.
 *
 * @param {"actor"|"token"|"world"} ownerType
 * @param {string|{sceneId: string, tokenId: string}|null} ownerId
 * @param {string} itemId
 * @returns {string}
 */
export function makeRecordKey(ownerType, ownerId, itemId) {
  if (ownerType === "token" && ownerId && typeof ownerId === "object") {
    return `token:${ownerId.sceneId}:${ownerId.tokenId}:${itemId}`;
  }
  return `${ownerType}:${ownerId ?? "world"}:${itemId}`;
}

/**
 * Perform a read-only provenance audit on a single skill document.
 *
 * @param {object} skill
 * @param {object} [options]
 * @param {"actor"|"token"|"world"} [options.ownerType="world"]
 * @param {string|null} [options.ownerId=null]
 * @param {string} [options.ownerName="World"]
 * @param {string|null} [options.ownerDocumentType=null]
 * @param {string|null} [options.sceneId=null]
 * @param {string|null} [options.sceneName=null]
 * @param {string|null} [options.tokenId=null]
 * @param {string|null} [options.tokenName=null]
 * @param {Array} [options.choices]
 * @param {(key: string) => string} [options.localize]
 * @returns {object|null}
 */
export function inspectSkillIdentity(skill, options = {}) {
  if (skill?.type !== "skill") return null;

  const ownerType = options.ownerType ?? "world";
  const sceneId = options.sceneId ?? null;
  const sceneName = options.sceneName ?? null;
  const tokenId = options.tokenId ?? null;
  const tokenName = options.tokenName ?? null;
  const ownerId =
    options.ownerId ??
    (ownerType === "token" && sceneId && tokenId
      ? `${sceneId}:${tokenId}`
      : null);
  const ownerName = options.ownerName ?? "World";
  const ownerDocumentType = options.ownerDocumentType ?? null;
  const choices = options.choices ?? getCoreSkillChoices(options.localize);

  const itemId = skill.id ?? skill._id ?? "";
  const itemUuid = skill.uuid ?? null;
  const recordKey =
    ownerType === "token" && sceneId && tokenId
      ? makeRecordKey(ownerType, { sceneId, tokenId }, itemId)
      : makeRecordKey(ownerType, ownerId, itemId);

  const systemFlags = skill.flags?.[SYSTEM_ID] ?? {};
  const flagCoreSkillId = systemFlags.coreSkillId;
  const confirmation = systemFlags[CONFIRMATION_FLAG] ?? null;
  const compendiumSource = skill._stats?.compendiumSource ?? null;
  const legacySourceId = skill.flags?.core?.sourceId ?? null;
  const babeleOriginalName = skill.flags?.babele?.originalName ?? null;
  const pack = skill.pack ?? skill.compendium?.collection ?? null;
  const coreFlag = Boolean(skill.system?.core);
  const level = skill.system?.level ?? 0;

  const provenanceSources = [];
  const invalidIssues = [];
  let foreignCompendiumSource = null;

  if (flagCoreSkillId !== undefined) {
    if (
      typeof flagCoreSkillId !== "string" ||
      !Object.hasOwn(CORE_SKILLS, flagCoreSkillId)
    ) {
      invalidIssues.push({
        source: "coreSkillId",
        value: flagCoreSkillId,
        code: "invalid-flag",
      });
    } else {
      provenanceSources.push({
        source: "coreSkillId",
        id: flagCoreSkillId,
      });
    }
  }

  for (const [sourceName, rawValue] of [
    ["compendiumSource", compendiumSource],
    ["legacySourceId", legacySourceId],
  ]) {
    if (!rawValue) continue;
    if (typeof rawValue !== "string") {
      invalidIssues.push({
        source: sourceName,
        value: rawValue,
        code: "invalid-source",
      });
      continue;
    }
    const match = INTERNAL_SKILL_UUID_RE.exec(rawValue);
    if (!match) {
      if (!foreignCompendiumSource) foreignCompendiumSource = rawValue;
      continue;
    }
    if (!Object.hasOwn(CORE_SKILLS, match[1])) {
      invalidIssues.push({
        source: sourceName,
        value: rawValue,
        code: "unknown-internal-skill-id",
      });
      continue;
    }
    provenanceSources.push({ source: sourceName, id: match[1] });
  }

  if (pack === INTERNAL_SKILLS_PACK) {
    if (!Object.hasOwn(CORE_SKILLS, itemId)) {
      invalidIssues.push({
        source: "pack",
        value: itemId,
        code: "unknown-internal-skill-id",
      });
    } else {
      provenanceSources.push({ source: "pack", id: itemId });
    }
  }

  if (
    typeof itemUuid === "string" &&
    itemUuid.startsWith(`Compendium.${INTERNAL_SKILLS_PACK}.`)
  ) {
    const match = INTERNAL_SKILL_UUID_RE.exec(itemUuid);
    const id = match?.[1];
    if (!id || !Object.hasOwn(CORE_SKILLS, id)) {
      invalidIssues.push({
        source: "uuid",
        value: itemUuid,
        code: "unknown-internal-skill-id",
      });
    } else {
      provenanceSources.push({ source: "uuid", id });
    }
  }

  const distinctIds = [...new Set(provenanceSources.map((s) => s.id))];

  if (
    confirmation?.source === GM_REPAIR_SOURCE &&
    confirmation.coreSkillId !== undefined &&
    distinctIds.length === 1 &&
    confirmation.coreSkillId !== distinctIds[0]
  ) {
    invalidIssues.push({
      source: CONFIRMATION_FLAG,
      value: confirmation.coreSkillId,
      code: "confirmation-mismatch",
    });
  }

  const hasConflict = invalidIssues.length > 0 || distinctIds.length > 1;
  let status;
  let reasonCode;
  let provenId = null;
  let repairable = false;
  let undoable = false;

  if (hasConflict) {
    status = "conflict";
    reasonCode =
      distinctIds.length > 1 ? "conflicting-provenance" : "invalid-provenance";
  } else if (distinctIds.length === 1) {
    [provenId] = distinctIds;
    const isGmConfirmed =
      confirmation?.source === GM_REPAIR_SOURCE &&
      confirmation?.coreSkillId === provenId;
    if (isGmConfirmed) {
      status = "confirmed";
      reasonCode = "gm-confirmed";
      undoable = true;
    } else {
      status = "proven";
      reasonCode = "proven-source";
    }
  } else if (coreFlag) {
    status = "unresolved-core";
    reasonCode = foreignCompendiumSource
      ? "foreign-source-core"
      : "missing-provenance-core";
    repairable = true;
  } else {
    status = "custom-or-unknown";
    reasonCode = foreignCompendiumSource
      ? "foreign-source-custom"
      : "missing-provenance-custom";
    repairable = true;
  }

  return {
    recordKey,
    itemId,
    itemUuid,
    name: skill.name ?? "",
    ownerType,
    ownerId,
    ownerName,
    ownerDocumentType,
    sceneId,
    sceneName,
    tokenId,
    tokenName,
    status,
    reasonCode,
    provenId,
    provenName: provenId ? CORE_SKILLS[provenId].name : null,
    provenKey: provenId ? CORE_SKILLS[provenId].key : null,
    repairable,
    undoable,
    metadata: {
      coreFlag,
      level,
      flagCoreSkillId: flagCoreSkillId ?? null,
      compendiumSource,
      legacySourceId,
      babeleOriginalName,
      foreignCompendiumSource,
      pack,
      confirmation,
    },
    provenanceSources,
    invalidIssues,
    suggestions: findSearchSuggestions(skill, choices),
  };
}

/**
 * Perform a read-only audit of all skill items in actors, unlinked scene
 * tokens, and world items.
 *
 * @param {object} worldData
 * @param {Iterable<object>} [worldData.actors=[]]
 * @param {Iterable<object>} [worldData.items=[]]
 * @param {Iterable<object>} [worldData.scenes=[]]
 * @param {object} [options]
 * @param {(key: string) => string} [options.localize]
 * @returns {{records: Array<object>, counts: object}}
 */
export function auditWorldSkills(
  { actors = [], items = [], scenes = [] } = {},
  options = {},
) {
  const choices = getCoreSkillChoices(options.localize);
  const records = [];

  for (const actor of actors) {
    const actorSkills =
      actor?.itemTypes?.skill ??
      Array.from(actor?.items ?? []).filter((item) => item?.type === "skill");
    for (const skill of actorSkills) {
      const record = inspectSkillIdentity(skill, {
        ownerType: "actor",
        ownerId: actor.id ?? actor._id ?? null,
        ownerName: actor.name ?? "",
        ownerDocumentType: actor.type ?? null,
        choices,
      });
      if (record) records.push(record);
    }
  }

  for (const scene of scenes) {
    const sceneId = scene?.id ?? scene?._id ?? null;
    const sceneName = scene?.name ?? "";
    const tokens = scene?.tokens ?? [];
    for (const token of tokens) {
      // Linked tokens share the world directory actor already audited above.
      if (!token || token.actorLink) continue;
      const tokenActor = token.actor;
      if (!tokenActor) continue;
      const tokenId = token.id ?? token._id ?? null;
      const tokenName = token.name ?? tokenActor.name ?? "";
      const ownerName = sceneName ? `${tokenName} (${sceneName})` : tokenName;
      const tokenSkills =
        tokenActor?.itemTypes?.skill ??
        Array.from(tokenActor?.items ?? []).filter(
          (item) => item?.type === "skill",
        );
      for (const skill of tokenSkills) {
        const record = inspectSkillIdentity(skill, {
          ownerType: "token",
          sceneId,
          sceneName,
          tokenId,
          tokenName,
          ownerName,
          ownerDocumentType: tokenActor.type ?? null,
          choices,
        });
        if (record) records.push(record);
      }
    }
  }

  for (const item of items) {
    if (item?.type !== "skill") continue;
    const record = inspectSkillIdentity(item, {
      ownerType: "world",
      ownerId: null,
      ownerName: options.worldLabel ?? "World",
      ownerDocumentType: null,
      choices,
    });
    if (record) records.push(record);
  }

  records.sort(
    (a, b) =>
      a.ownerName.localeCompare(b.ownerName) ||
      a.name.localeCompare(b.name) ||
      a.itemId.localeCompare(b.itemId) ||
      a.recordKey.localeCompare(b.recordKey),
  );

  const counts = {
    total: records.length,
    unresolved: 0,
    conflicts: 0,
    customOrUnknown: 0,
    confirmed: 0,
    proven: 0,
  };
  for (const record of records) {
    if (record.status === "unresolved-core") counts.unresolved += 1;
    else if (record.status === "conflict") counts.conflicts += 1;
    else if (record.status === "custom-or-unknown") counts.customOrUnknown += 1;
    else if (record.status === "confirmed") counts.confirmed += 1;
    else if (record.status === "proven") counts.proven += 1;
  }

  return { records, counts };
}

/**
 * Filter audited skill records by view scope and search text.
 *
 * @param {Array<object>} records
 * @param {object} [filters]
 * @param {"unresolved"|"all"|"confirmed"} [filters.scope="unresolved"]
 * @param {string} [filters.search=""]
 * @returns {Array<object>}
 */
export function filterAuditRecords(
  records,
  { scope = "unresolved", search = "" } = {},
) {
  const query = normalizeName(search);
  return records.filter((record) => {
    if (scope === "unresolved") {
      if (record.status !== "unresolved-core" && record.status !== "conflict") {
        return false;
      }
    } else if (scope === "confirmed") {
      if (record.status !== "confirmed") return false;
    }

    if (!query) return true;
    const haystacks = [
      record.ownerName,
      record.sceneName,
      record.tokenName,
      record.sceneId,
      record.tokenId,
      record.name,
      record.itemId,
      record.provenName,
      record.metadata.babeleOriginalName,
      ...record.suggestions.map((s) => s.name),
    ];
    return haystacks.some((value) => normalizeName(value).includes(query));
  });
}

/**
 * Build an exact, non-mutating repair plan from explicit GM per-record selections.
 * Rejects conflicting provenance and invalid targets; skips idempotent repeats.
 *
 * @param {Array<object>} records
 * @param {Record<string, string>} selections - Map of recordKey -> CORE_SKILLS id (or "" to leave unchanged)
 * @param {object} [context]
 * @param {string|null} [context.userId=null]
 * @param {string|null} [context.userName=null]
 * @param {string} [context.confirmedAt]
 * @returns {{updates: Array<object>, rejected: Array<object>, skipped: Array<object>}}
 */
export function planSkillIdentityRepairs(
  records,
  selections = {},
  context = {},
) {
  const byKey = new Map(records.map((record) => [record.recordKey, record]));
  const confirmedAt = context.confirmedAt ?? new Date().toISOString();
  const updates = [];
  const rejected = [];
  const skipped = [];

  for (const [recordKey, targetId] of Object.entries(selections)) {
    if (!targetId) continue;
    const record = byKey.get(recordKey);
    if (!record) {
      rejected.push({
        recordKey,
        targetId,
        reasonCode: "record-not-found",
      });
      continue;
    }
    if (typeof targetId !== "string" || !Object.hasOwn(CORE_SKILLS, targetId)) {
      rejected.push({
        recordKey,
        record,
        targetId,
        reasonCode: "invalid-target-skill",
      });
      continue;
    }
    if (record.status === "conflict") {
      rejected.push({
        recordKey,
        record,
        targetId,
        reasonCode: "conflicting-provenance",
      });
      continue;
    }
    if (record.provenId) {
      if (record.provenId === targetId) {
        skipped.push({
          recordKey,
          record,
          targetId,
          reasonCode: "already-mapped",
        });
      } else {
        rejected.push({
          recordKey,
          record,
          targetId,
          reasonCode: "existing-provenance-conflict",
        });
      }
      continue;
    }

    const confirmation = {
      source: GM_REPAIR_SOURCE,
      coreSkillId: targetId,
      confirmedBy: context.userId ?? null,
      confirmedByName: context.userName ?? null,
      confirmedAt,
    };

    updates.push({
      recordKey,
      ownerType: record.ownerType,
      ownerId: record.ownerId,
      ownerName: record.ownerName,
      sceneId: record.sceneId ?? null,
      tokenId: record.tokenId ?? null,
      itemId: record.itemId,
      itemName: record.name,
      targetId,
      targetName: CORE_SKILLS[targetId].name,
      targetKey: CORE_SKILLS[targetId].key,
      confirmation,
      updateData: {
        _id: record.itemId,
        [`flags.${SYSTEM_ID}.coreSkillId`]: targetId,
        [`flags.${SYSTEM_ID}.${CONFIRMATION_FLAG}`]: confirmation,
      },
    });
  }

  return { updates, rejected, skipped };
}

/**
 * Build an exact, non-mutating undo plan that removes ONLY metadata added by
 * GM-confirmed repairs (coreSkillId + coreSkillIdentityConfirmation).
 *
 * @param {Array<object>} records
 * @param {Array<string>} recordKeys
 * @returns {{updates: Array<object>, rejected: Array<object>}}
 */
export function planSkillIdentityUndo(records, recordKeys = []) {
  const byKey = new Map(records.map((record) => [record.recordKey, record]));
  const updates = [];
  const rejected = [];

  for (const recordKey of recordKeys) {
    const record = byKey.get(recordKey);
    if (!record) {
      rejected.push({ recordKey, reasonCode: "record-not-found" });
      continue;
    }
    if (!record.undoable) {
      rejected.push({
        recordKey,
        record,
        reasonCode: "not-gm-repaired",
      });
      continue;
    }

    updates.push({
      recordKey,
      ownerType: record.ownerType,
      ownerId: record.ownerId,
      ownerName: record.ownerName,
      sceneId: record.sceneId ?? null,
      tokenId: record.tokenId ?? null,
      itemId: record.itemId,
      itemName: record.name,
      previousCoreSkillId: record.provenId,
      previousCoreSkillName: record.provenName,
      updateData: {
        _id: record.itemId,
        [`flags.${SYSTEM_ID}.-=coreSkillId`]: null,
        [`flags.${SYSTEM_ID}.-=${CONFIRMATION_FLAG}`]: null,
      },
    });
  }

  return { updates, rejected };
}

/**
 * Group planned repair/undo updates by owning document (world Actor, unlinked
 * scene Token synthetic actor, or world Items collection) and apply them using
 * the supplied resolvers. Token updates strictly resolve through scene/token
 * synthetic actors and never mutate directory actors or other tokens.
 *
 * @param {Array<object>} updates
 * @param {object} [resolvers]
 * @param {(actorId: string) => object|null|undefined} [resolvers.getActor]
 * @param {(sceneId: string, tokenId: string) => object|null|undefined} [resolvers.getToken]
 * @param {(worldUpdates: Array<object>) => Promise<unknown>} [resolvers.updateWorldItems]
 * @returns {Promise<number>} Number of updated item documents
 */
export async function applySkillIdentityUpdates(updates, resolvers = {}) {
  const actorGroups = new Map();
  const tokenGroups = new Map();
  const worldUpdates = [];

  for (const entry of updates) {
    if (entry.ownerType === "actor") {
      if (!actorGroups.has(entry.ownerId)) {
        actorGroups.set(entry.ownerId, []);
      }
      actorGroups.get(entry.ownerId).push(entry.updateData);
    } else if (entry.ownerType === "token") {
      if (!entry.sceneId || !entry.tokenId) continue;
      const tokenKey = `${entry.sceneId}:${entry.tokenId}`;
      if (!tokenGroups.has(tokenKey)) {
        tokenGroups.set(tokenKey, {
          sceneId: entry.sceneId,
          tokenId: entry.tokenId,
          updates: [],
        });
      }
      tokenGroups.get(tokenKey).updates.push(entry.updateData);
    } else if (entry.ownerType === "world") {
      worldUpdates.push(entry.updateData);
    }
  }

  let appliedCount = 0;
  for (const [actorId, actorUpdates] of actorGroups.entries()) {
    const actor = resolvers.getActor?.(actorId);
    if (!actor || !actorUpdates.length) continue;
    await actor.updateEmbeddedDocuments("Item", actorUpdates);
    appliedCount += actorUpdates.length;
  }

  for (const group of tokenGroups.values()) {
    const token = resolvers.getToken?.(group.sceneId, group.tokenId);
    if (!token || token.actorLink) continue;
    const tokenActor = token.actor;
    if (!tokenActor || !tokenActor.isToken || !group.updates.length) continue;
    await tokenActor.updateEmbeddedDocuments("Item", group.updates);
    appliedCount += group.updates.length;
  }

  if (worldUpdates.length && typeof resolvers.updateWorldItems === "function") {
    await resolvers.updateWorldItems(worldUpdates);
    appliedCount += worldUpdates.length;
  }

  return appliedCount;
}
