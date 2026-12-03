import BaseMigrationScript from "../base-migration-script.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import {
  getBundledDlcPackNames,
  relinkBundledDlcContent,
} from "../bundled-dlc-links.js";

export default class BundleDlcReferences extends BaseMigrationScript {
  static version = 51;
  static name = "Repoint existing DLC content to the system bundle";

  #packNames;
  get packNames() {
    this.#packNames ??= getBundledDlcPackNames(game.system.packs);
    return this.#packNames;
  }

  async updateItem(itemData) {
    relinkBundledDlcContent(itemData, this.packNames);
  }

  async updateActor(actorData) {
    relinkBundledDlcContent(actorData, this.packNames);
  }

  async _relinkDocument(document, omit = []) {
    const data = document.toObject();
    for (const key of omit) delete data[key];
    if (relinkBundledDlcContent(data, this.packNames)) {
      await document.update(data, { noHook: true });
    }
  }

  async _relinkScene(scene) {
    // Misc migrations run before actor migrations. Leave synthetic actor data
    // to MigrationRunner, which must first upgrade any legacy item schemas.
    await this._relinkDocument(scene, ["tokens"]);
    for (const token of scene.tokens) {
      await this._relinkDocument(token, ["delta", "actorData"]);
    }
  }

  async migrateMisc() {
    // CPR_SKIP_DLC builds must retain their external module references.
    if (!this.packNames.length) return;
    await game.cpr?.MigrationRunner?.waitForCanvasReady();
    for (const collection of [game.journal, game.tables, game.macros]) {
      for (const document of collection) await this._relinkDocument(document);
    }
    for (const scene of game.scenes) await this._relinkScene(scene);

    // Item/Actor packs, including locked packs, are handled by MigrationRunner.
    // Cover other saved world documents here and restore each pack's lock.
    for (const type of ["JournalEntry", "RollTable", "Macro", "Scene"]) {
      for (const pack of SystemUtils.GetCompendiaByType("world", type)) {
        const wasLocked = pack.locked;
        if (wasLocked) await pack.configure({ locked: false });
        try {
          for (const document of await pack.getDocuments()) {
            if (type === "Scene") await this._relinkScene(document);
            else await this._relinkDocument(document);
          }
        } finally {
          if (wasLocked) await pack.configure({ locked: true });
        }
      }
    }

    for (const key of [
      "dvRollTableCompendium",
      "criticalInjuryRollTableCompendium",
      "netArchRollTableCompendium",
    ]) {
      const data = { value: game.settings.get(game.system.id, key) };
      if (relinkBundledDlcContent(data, this.packNames)) {
        await game.settings.set(game.system.id, key, data.value);
      }
    }
  }
}
