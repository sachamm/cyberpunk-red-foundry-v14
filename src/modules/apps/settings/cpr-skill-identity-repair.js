import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import {
  auditWorldSkills,
  filterAuditRecords,
  getCoreSkillChoices,
  planSkillIdentityRepairs,
  planSkillIdentityUndo,
} from "../../utils/skill-identity-repair.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const STATUS_LABELS = {
  "unresolved-core": "CPR.skillIdentityRepair.status.unresolvedCore",
  conflict: "CPR.skillIdentityRepair.status.conflict",
  "custom-or-unknown": "CPR.skillIdentityRepair.status.customOrUnknown",
  confirmed: "CPR.skillIdentityRepair.status.confirmed",
  proven: "CPR.skillIdentityRepair.status.proven",
};

const REASON_LABELS = {
  "missing-provenance-core":
    "CPR.skillIdentityRepair.reason.missingProvenanceCore",
  "foreign-source-core": "CPR.skillIdentityRepair.reason.foreignSourceCore",
  "missing-provenance-custom":
    "CPR.skillIdentityRepair.reason.missingProvenanceCustom",
  "foreign-source-custom": "CPR.skillIdentityRepair.reason.foreignSourceCustom",
  "conflicting-provenance":
    "CPR.skillIdentityRepair.reason.conflictingProvenance",
  "invalid-provenance": "CPR.skillIdentityRepair.reason.invalidProvenance",
  "gm-confirmed": "CPR.skillIdentityRepair.reason.gmConfirmed",
  "proven-source": "CPR.skillIdentityRepair.reason.provenSource",
  "record-not-found": "CPR.skillIdentityRepair.reason.recordNotFound",
  "invalid-target-skill": "CPR.skillIdentityRepair.reason.invalidTargetSkill",
  "existing-provenance-conflict":
    "CPR.skillIdentityRepair.reason.existingProvenanceConflict",
  "already-mapped": "CPR.skillIdentityRepair.reason.alreadyMapped",
  "not-gm-repaired": "CPR.skillIdentityRepair.reason.notGmRepaired",
};

/**
 * Group planned item updates by owning Actor (or world Items collection) and
 * apply them via Foundry's standard document update APIs.
 *
 * @param {Array<object>} updates
 * @returns {Promise<number>} Number of updated item documents
 */
async function executeDocumentUpdates(updates) {
  const actorGroups = new Map();
  const worldUpdates = [];

  for (const entry of updates) {
    if (entry.ownerType === "actor") {
      if (!actorGroups.has(entry.ownerId)) {
        actorGroups.set(entry.ownerId, []);
      }
      actorGroups.get(entry.ownerId).push(entry.updateData);
    } else if (entry.ownerType === "world") {
      worldUpdates.push(entry.updateData);
    }
  }

  let appliedCount = 0;
  for (const [actorId, actorUpdates] of actorGroups.entries()) {
    const actor = game.actors.get(actorId);
    if (!actor || !actorUpdates.length) continue;
    await actor.updateEmbeddedDocuments("Item", actorUpdates);
    appliedCount += actorUpdates.length;
  }

  if (worldUpdates.length) {
    await Item.updateDocuments(worldUpdates);
    appliedCount += worldUpdates.length;
  }

  return appliedCount;
}

/**
 * GM-only application for auditing historical skill items, previewing explicit
 * per-record built-in skill identity mappings, applying confirmed repairs, and
 * undoing metadata added by previous GM repairs.
 */
export default class CPRSkillIdentityRepair extends HandlebarsApplicationMixin(
  ApplicationV2,
) {
  constructor(options = {}) {
    super(options);
    this.scope = "unresolved";
    this.search = "";
    this.selections = {};
    this.mode = "audit";
    this.pendingPlan = null;
    this.lastBanner = null;
  }

  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    id: "cpr-skill-identity-repair",
    classes: ["cpr", "cpr-skill-identity-repair"],
    tag: "div",
    position: {
      width: 960,
      height: 680,
    },
    window: {
      icon: "fa-solid fa-wrench",
      title: "CPR.settings.skillIdentityRepairMenu.title",
      resizable: true,
    },
    actions: {
      setScope: CPRSkillIdentityRepair.#onSetScope,
      refresh: CPRSkillIdentityRepair.#onRefresh,
      preview: CPRSkillIdentityRepair.#onPreview,
      cancelPreview: CPRSkillIdentityRepair.#onCancelPreview,
      apply: CPRSkillIdentityRepair.#onApply,
      undoRecord: CPRSkillIdentityRepair.#onUndoRecord,
      undoAll: CPRSkillIdentityRepair.#onUndoAll,
    },
  };

  /** @inheritDoc */
  static PARTS = {
    body: {
      template: `systems/${CPR.systemId}/templates/apps/settings/cpr-skill-identity-repair.hbs`,
    },
  };

  get title() {
    return `${game.system.title}: ${SystemUtils.Localize(
      this.options.window.title,
    )}`;
  }

  /**
   * Perform a fresh read-only audit of all skills in the current world.
   *
   * @returns {{records: Array<object>, counts: object}}
   */
  // eslint-disable-next-line class-methods-use-this
  auditWorld() {
    return auditWorldSkills(
      {
        actors: game.actors.contents,
        items: game.items.contents,
      },
      {
        localize: (key) => SystemUtils.Localize(key),
        worldLabel: SystemUtils.Localize("CPR.skillIdentityRepair.worldOwner"),
      },
    );
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const choices = getCoreSkillChoices((key) => SystemUtils.Localize(key));
    const { records, counts } = this.auditWorld();

    // Drop stale selections for records that no longer exist or are no longer repairable.
    const recordMap = new Map(records.map((r) => [r.recordKey, r]));
    for (const key of Object.keys(this.selections)) {
      const rec = recordMap.get(key);
      if (!rec || !rec.repairable) delete this.selections[key];
    }

    const filtered = filterAuditRecords(records, {
      scope: this.scope,
      search: this.search,
    });

    const rows = filtered.map((record) => {
      const selectedTarget = this.selections[record.recordKey] ?? "";
      const metadataParts = [];
      if (record.metadata.compendiumSource) {
        metadataParts.push(
          `compendiumSource: ${record.metadata.compendiumSource}`,
        );
      }
      if (record.metadata.legacySourceId) {
        metadataParts.push(`sourceId: ${record.metadata.legacySourceId}`);
      }
      if (record.metadata.babeleOriginalName) {
        metadataParts.push(
          `babele.originalName: ${record.metadata.babeleOriginalName}`,
        );
      }
      if (record.metadata.flagCoreSkillId !== null) {
        metadataParts.push(
          `coreSkillId: ${String(record.metadata.flagCoreSkillId)}`,
        );
      }
      if (record.metadata.confirmation?.confirmedAt) {
        metadataParts.push(
          `confirmed: ${record.metadata.confirmation.confirmedByName ?? ""} @ ${record.metadata.confirmation.confirmedAt}`,
        );
      }

      const suggestionText = record.suggestions.map((s) => s.name).join(", ");
      return {
        ...record,
        selectedTarget,
        statusLabel: SystemUtils.Localize(
          STATUS_LABELS[record.status] ?? STATUS_LABELS["custom-or-unknown"],
        ),
        reasonLabel: SystemUtils.Localize(
          REASON_LABELS[record.reasonCode] ??
            REASON_LABELS["missing-provenance-custom"],
        ),
        metadataSummary: metadataParts.join(" | "),
        suggestionText,
        hasSuggestions: record.suggestions.length > 0,
      };
    });

    const selectedCount = Object.values(this.selections).filter(Boolean).length;

    let preview = null;
    if (this.mode === "preview" && this.pendingPlan) {
      preview = {
        updates: this.pendingPlan.updates,
        rejected: this.pendingPlan.rejected.map((entry) => ({
          ...entry,
          reasonLabel: SystemUtils.Localize(
            REASON_LABELS[entry.reasonCode] ??
              REASON_LABELS["conflicting-provenance"],
          ),
        })),
        skipped: this.pendingPlan.skipped.map((entry) => ({
          ...entry,
          reasonLabel: SystemUtils.Localize(
            REASON_LABELS[entry.reasonCode] ?? REASON_LABELS["already-mapped"],
          ),
        })),
        canApply: this.pendingPlan.updates.length > 0,
      };
    }

    return {
      ...context,
      isGM: Boolean(game.user?.isGM),
      mode: this.mode,
      isAuditMode: this.mode === "audit",
      isPreviewMode: this.mode === "preview",
      scope: this.scope,
      isUnresolvedScope: this.scope === "unresolved",
      isAllScope: this.scope === "all",
      isConfirmedScope: this.scope === "confirmed",
      search: this.search,
      counts,
      unresolvedAndConflictCount: counts.unresolved + counts.conflicts,
      choices,
      rows,
      hasRows: rows.length > 0,
      selectedCount,
      canPreview: selectedCount > 0,
      hasUndoable: counts.confirmed > 0,
      preview,
      lastBanner: this.lastBanner,
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    if (!root) return;

    const searchInput = root.querySelector('input[name="skillRepairSearch"]');
    if (searchInput) {
      searchInput.addEventListener("input", (event) => {
        this.search = event.currentTarget.value ?? "";
        this.render({ force: true });
      });
    }

    for (const select of root.querySelectorAll("select[data-record-key]")) {
      select.addEventListener("change", (event) => {
        const key = event.currentTarget.dataset.recordKey;
        const val = event.currentTarget.value;
        if (val) this.selections[key] = val;
        else delete this.selections[key];

        const count = Object.values(this.selections).filter(Boolean).length;
        const previewBtn = root.querySelector('[data-action="preview"]');
        if (previewBtn) {
          previewBtn.disabled = count === 0;
          const badge = previewBtn.querySelector(".cpr-repair-selected-count");
          if (badge) badge.textContent = String(count);
        }
      });
    }
  }

  /**
   * Switch audit filter scope (unresolved, all, confirmed).
   *
   * @this {CPRSkillIdentityRepair}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static async #onSetScope(_event, target) {
    const nextScope = target.dataset.scope;
    if (!["unresolved", "all", "confirmed"].includes(nextScope)) return;
    this.scope = nextScope;
    this.mode = "audit";
    this.pendingPlan = null;
    await this.render({ force: true });
  }

  /**
   * Re-run the read-only audit without mutating any documents.
   *
   * @this {CPRSkillIdentityRepair}
   */
  static async #onRefresh() {
    this.mode = "audit";
    this.pendingPlan = null;
    this.lastBanner = null;
    await this.render({ force: true });
  }

  /**
   * Build and display the exact preview of selected identity-metadata changes.
   *
   * @this {CPRSkillIdentityRepair}
   */
  static async #onPreview() {
    if (!game.user?.isGM) return;
    const { records } = this.auditWorld();
    this.pendingPlan = planSkillIdentityRepairs(records, this.selections, {
      userId: game.user.id,
      userName: game.user.name,
    });
    this.mode = "preview";
    this.lastBanner = null;
    await this.render({ force: true });
  }

  /**
   * Cancel preview without modifying any documents.
   *
   * @this {CPRSkillIdentityRepair}
   */
  static async #onCancelPreview() {
    this.mode = "audit";
    this.pendingPlan = null;
    this.lastBanner = {
      type: "info",
      text: SystemUtils.Localize("CPR.skillIdentityRepair.banner.cancelled"),
    };
    await this.render({ force: true });
  }

  /**
   * Re-validate live provenance and apply only confirmed, non-conflicting repairs.
   *
   * @this {CPRSkillIdentityRepair}
   */
  static async #onApply() {
    if (!game.user?.isGM) return;
    const { records } = this.auditWorld();
    const freshPlan = planSkillIdentityRepairs(records, this.selections, {
      userId: game.user.id,
      userName: game.user.name,
    });
    const appliedCount = await executeDocumentUpdates(freshPlan.updates);
    for (const entry of freshPlan.updates) {
      delete this.selections[entry.recordKey];
    }
    this.mode = "audit";
    this.pendingPlan = null;
    this.lastBanner = {
      type: "success",
      text: SystemUtils.Format("CPR.skillIdentityRepair.banner.applied", {
        count: appliedCount,
        rejected: freshPlan.rejected.length,
        skipped: freshPlan.skipped.length,
      }),
    };
    await this.render({ force: true });
  }

  /**
   * Undo GM-added identity metadata for a single repaired skill record.
   *
   * @this {CPRSkillIdentityRepair}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static async #onUndoRecord(_event, target) {
    if (!game.user?.isGM) return;
    const recordKey = target.dataset.recordKey;
    if (!recordKey) return;
    const { records } = this.auditWorld();
    const undoPlan = planSkillIdentityUndo(records, [recordKey]);
    const undoneCount = await executeDocumentUpdates(undoPlan.updates);
    this.lastBanner = {
      type: undoneCount > 0 ? "success" : "warning",
      text: SystemUtils.Format("CPR.skillIdentityRepair.banner.undone", {
        count: undoneCount,
      }),
    };
    await this.render({ force: true });
  }

  /**
   * Undo GM-added identity metadata for all GM-repaired skill records.
   *
   * @this {CPRSkillIdentityRepair}
   */
  static async #onUndoAll() {
    if (!game.user?.isGM) return;
    const { records } = this.auditWorld();
    const undoKeys = records.filter((r) => r.undoable).map((r) => r.recordKey);
    const undoPlan = planSkillIdentityUndo(records, undoKeys);
    const undoneCount = await executeDocumentUpdates(undoPlan.updates);
    this.lastBanner = {
      type: undoneCount > 0 ? "success" : "warning",
      text: SystemUtils.Format("CPR.skillIdentityRepair.banner.undone", {
        count: undoneCount,
      }),
    };
    await this.render({ force: true });
  }
}
