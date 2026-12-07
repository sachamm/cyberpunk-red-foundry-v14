import BaseMigrationScript from "../base-migration-script.js";
import LOGGER from "../../../utils/cpr-logger.js";
import {
  backfillCoreSkillIdentity,
  coreSkillId,
} from "../../../utils/skill-identity.js";

/** Preserve names/keys/IDs; unresolved historical skills require evidence, never a guess. */
export default class CoreSkillIdentity extends BaseMigrationScript {
  static version = 52;
  static name = "Preserve proven core skill identity";
  static documentFilters = {
    Item: { types: ["skill"], mixins: [] },
    Actor: { types: ["character", "mook", "container"], mixins: [] },
  };

  unresolved = new Map();

  async updateItem(item) {
    backfillCoreSkillIdentity(item);
    if (
      !coreSkillId(item) &&
      (item.system?.core || item.flags?.[game.system.id]?.coreSkillId)
    ) {
      const id = item.uuid ?? item._id;
      this.unresolved.set(id, { uuid: id, name: item.name });
    }
  }

  report() {
    if (this.unresolved.size) {
      LOGGER.warn(
        "Core skill identity: unresolved records left unchanged; review source provenance (#21).",
      );
      LOGGER.log(JSON.stringify(Array.from(this.unresolved.values())));
    }
  }
}
