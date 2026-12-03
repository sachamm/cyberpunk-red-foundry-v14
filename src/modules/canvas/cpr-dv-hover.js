import { getRangedDistance, getWeaponDvs } from "../utils/cpr-dv.js";

/**
 * Token-side DV text adapted from Diwako's scripts/dvDisplay.js at
 * 59eea7a464ead79a308dadb11957874ba29c3326, Copyright (c) 2023 diwako.
 * MIT; see LICENSES/diwako-cpred-additions-MIT.txt.
 * Uses v14 hooks, current combatant ownership, and cancellable async lookups.
 */
export class CPRDvHoverDisplay {
  #target = null;
  #display = null;
  #generation = 0;

  get target() {
    return this.#target;
  }

  setHovered(token, hovered) {
    if (hovered) this.#target = token;
    else if (this.#target === token) this.#target = null;
    this.clear();
  }

  clear() {
    this.#generation++;
    if (this.#display && !this.#display.destroyed) this.#display.destroy();
    this.#display = null;
  }

  reset() {
    this.#target = null;
    this.clear();
  }

  #getSource() {
    const target = this.#target;
    if (
      !canvas.ready ||
      !game.combat?.started ||
      !game.settings.get(game.system.id, "dvHoverDisplay") ||
      !target?.visible ||
      target.destroyed ||
      (target.document.hidden && !game.user.isGM)
    )
      return null;
    const source = game.combat.combatant?.token?.object;
    if (
      !source ||
      source === target ||
      source.destroyed ||
      !source.visible ||
      !source.isOwner ||
      (source.document.hidden && !game.user.isGM) ||
      source.document.parent?.id !== canvas.scene.id ||
      target.document.parent?.id !== canvas.scene.id ||
      !["character", "mook"].includes(source.actor?.type)
    )
      return null;
    return source;
  }

  async refresh() {
    this.clear();
    const generation = this.#generation;
    const target = this.#target;
    const source = this.#getSource();
    if (!source) return;
    const rows = await getWeaponDvs(
      source.actor,
      getRangedDistance(source, target),
    );
    // A mouse exit, turn/scene change, or permission update can occur mid-lookup.
    if (
      generation !== this.#generation ||
      this.#target !== target ||
      this.#getSource() !== source ||
      !rows.length
    )
      return;

    const displayText = rows
      .map((row) => {
        const name = row.autofire
          ? game.i18n.format("CPR.dvHover.autofireWeapon", {
              name: row.name,
              autofire: game.i18n.localize(
                "CPR.global.itemType.skill.autofire",
              ),
            })
          : row.name;
        const dv = row.unavailable
          ? game.i18n.localize("CPR.dvHover.tableUnavailable")
          : (row.dv ?? game.i18n.localize("CPR.dvHover.outOfRange"));
        return game.i18n.format("CPR.dvHover.weaponDv", { name, dv });
      })
      .join("\n");

    const style = CONFIG.canvasTextStyle.clone();
    style.align = "left";
    const text = new foundry.canvas.containers.PreciseText(displayText, style);
    text.name = "cpr-dv-hover";
    text.eventMode = "none";
    text.anchor.set(0, 0);
    text.position.set(target.w + 15, 0);
    text.zIndex = 100;
    this.#display = target.addChild(text);
  }
}

export const dvHoverDisplay = new CPRDvHoverDisplay();
