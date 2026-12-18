import * as CPRRolls from "../rolls/cpr-rolls.js";
import CPR from "../system/config.js";
import LOGGER from "../utils/cpr-logger.js";
import SystemUtils from "../utils/cpr-systemUtils.js";
import { coreSkillId } from "../utils/skill-identity.js";

// Item mixins
import Attackable from "./mixins/cpr-attackable.js";
import Effects from "./mixins/cpr-effects.js";
import Electronic from "./mixins/cpr-electronic.js";
import Equippable from "./mixins/cpr-equippable.js";
import Loadable from "./mixins/cpr-loadable.js";
import Installable from "./mixins/cpr-installable.js";
import Physical from "./mixins/cpr-physical.js";
import Quality from "./mixins/cpr-quality.js";
import Stackable from "./mixins/cpr-stackable.js";
import Upgradable from "./mixins/cpr-upgradable.js";
import Valuable from "./mixins/cpr-valuable.js";
import Container, { ContainerUtils } from "./mixins/cpr-container.js";

/**
 * We extend the base Item object (document) provided by Foundry. All items in the system derive from it.
 * By itself, it is mostly useless and too generic to be used practically in game.
 *
 * @extends {Item}
 */
export default class CPRItem extends Item {
  /**
   * Create items and rebuild installed-item references for newly created world items.
   *
   * Foundry's single-document creation delegates to this bulk method, as do
   * compendium imports. Handling installed items here keeps both paths aligned.
   *
   * @override
   * @param {Object[]} data - Raw data from which the Items are created
   * @param {Object} operation - Options for the Item creation operation
   * @param {Boolean} operation.cprSkipInstalledProcessing - Skip installed-item reconstruction handled by the caller
   * @returns {Promise<CPRItem[]>} The created Items
   */
  static async createDocuments(data = [], operation = {}) {
    const items = await super.createDocuments(data, operation);
    if (operation.cprSkipInstalledProcessing) return items;

    for (const item of items) {
      // Embedded items have their installed data handled by their owning Actor.
      // Compendium items keep their install tree serialized until world import.
      if (item.parent || item.pack) continue;

      const installTree = ContainerUtils.getInstallTreeFlag(item);
      if (installTree) {
        await item.importInstalledToWorld(true);
        continue;
      }
      if (!item.system.hasInstalled) continue;

      // World item templates can reference existing installed world items. Make
      // unique copies so each created parent owns its own installed-item tree.
      const installedItemList = item.system.installedItems.list
        .map((id) => game.items.get(id))
        .filter(Boolean);
      await item.update({
        "system.installedItems": { list: [], usedSlots: 0 },
      });
      await item.installItems(installedItemList);
    }

    return items;
  }

  /**
   * Expose roll data for `@`-references in this item's own formulas (e.g. a weapon's damage field).
   * Merges the owning actor's roll data — so `@stats.body`, `@skills.handgun` resolve — and exposes the
   * item's own system data under `@item`.
   *
   * @override
   * @returns {Object}
   */
  getRollData() {
    const actorData = this.actor?.getRollData() ?? {};
    return { ...actorData, item: this.system };
  }

  /**
   * Apply system-specific rules to direct world and actor-owned item updates.
   * Foundry handles the parent document when super.update persists the changes.
   * @override
   * @param {Object} data - details/changes for the Item itself
   * @param {Object} options options (from Foundry) to the Item update process
   */
  update(data, options = {}) {
    const cprData = data;
    const incomingType = data["system.type"] ?? data.system?.type;
    if (
      incomingType === "cyberwareInternal" ||
      incomingType === "cyberwareExternal" ||
      incomingType === "fashionware"
    ) {
      if (data.system && typeof data.system === "object") {
        cprData.system.isFoundational = false;
      } else {
        cprData["system.isFoundational"] = false;
      }
    }
    if (this.type === "weapon") {
      if (data["system.dvTable"] === null) cprData["system.dvTable"] = "";
      if (data.system?.dvTable === null) cprData.system.dvTable = "";
    }

    // If an AE has a usage !== "toggled", then any active effects should not be disabled
    // (ie: Always On, Installed, etc) otherwise the disabled flag takes precedence when
    // determining if the effect is suppressed or not
    const usage = data["system.usage"] ?? data.system?.usage;
    if (usage && usage !== this.system.usage) {
      if (usage !== "toggled" && usage !== "snorted") {
        this.effects.forEach((e) => {
          if (e.disabled) {
            this.toggleEffect(e._id);
          }
        });
      }
    }
    return super.update(cprData, options);
  }

  /**
   * Before deleting a container item, prompt the user whether to delete nested installed items,
   * or just uninstall them. NOTE: This function affects world items only. See `_deleteOwnedItem` (cpr-actor-sheet.js)
   * and `deleteEmbeddedDocuments` (cpr-actor.js) for owned items.
   *
   * @override
   * @param {Object} context
   * @returns {Promise<CPRItem>}
   */
  async delete(context) {
    if (!this.system.hasInstalled || this.pack) return super.delete(context);

    const formData = await ContainerUtils.confirmContainerDelete(this);
    if (!formData)
      return LOGGER.debug("Form submission cancelled or dialog closed.");
    if (formData.deleteInstalled) {
      const deleteItems = this.recursiveGetAllInstalledItems().map((i) => i.id);
      Item.deleteDocuments(deleteItems);

      // Remove flags so that the datapoint does not get bloated.
      const showInstallFlag = { [`-=${this.id}`]: null };
      deleteItems.forEach((id) => {
        showInstallFlag[`-=${id}`] = null;
      });
      game.user.setFlag(game.system.id, "showInstalledList", showInstallFlag);
    }
    return super.delete(context);
  }

  /**
   * Load all behavior mixins configured in the item's data model.
   *
   * @public
   */
  loadMixins() {
    const mixins = SystemUtils.getMixins(this.type);
    const cprItemData = this.system;
    for (let m = 0; m < mixins.length; m += 1) {
      switch (mixins[m]) {
        case CPR.mixinNames.ATTACKABLE: {
          Attackable.call(this);
          break;
        }
        case CPR.mixinNames.EFFECTS: {
          Effects.call(this);
          cprItemData.allowedUsage = this.getAllowedUsage();
          // To Do: we could toggle on/off if there's exactly 1 effect enforced...
          break;
        }
        case CPR.mixinNames.ELECTRONIC: {
          Electronic.call(this);
          break;
        }
        case CPR.mixinNames.EQUIPPABLE: {
          Equippable.call(this);
          break;
        }
        case CPR.mixinNames.LOADABLE: {
          Loadable.call(this);
          break;
        }
        case CPR.mixinNames.INSTALLABLE: {
          Installable.call(this);
          break;
        }
        case CPR.mixinNames.CONTAINER: {
          Container.call(this);
          break;
        }
        case CPR.mixinNames.PHYSICAL: {
          Physical.call(this);
          break;
        }
        case CPR.mixinNames.QUALITY: {
          Quality.call(this);
          break;
        }
        case CPR.mixinNames.STACKABLE: {
          Stackable.call(this);
          break;
        }
        case CPR.mixinNames.UPGRADABLE: {
          Upgradable.call(this);
          break;
        }
        case CPR.mixinNames.VALUABLE: {
          Valuable.call(this);
          break;
        }
        default:
          LOGGER.warn(`Tried to load an unknown mixin, ${mixins[m]}`);
      }
      // LOGGER.debug(`Added mixin ${mixins[m]} to ${this.id}`);
    }
  }

  /**
   * Whenever an item is created or updated this method is called by Foundry. We use it
   * to add in the "mixins" enabled for this item type.
   *
   * This seems excessive (once on item creation seems enough) but this is what DND5E does.
   *
   * @override
   */
  prepareDerivedData() {
    super.prepareDerivedData();
    this.loadMixins();
  }

  /**
   * We override this function so that when items that have installed items in them are exported,
   * either to JSON or to compendia, we package the data of their installed items with them. Then,
   * when these are imported this data can be converted into actual items in the world.
   *
   * @override
   * @param {CompendiumCollection} [pack]   A specific pack being exported to
   * @param {object} [options]              Additional options which modify how the document is converted
   * @param {boolean} [options.clearFlags=false]      Clear the flags object
   * @param {boolean} [options.clearSource=true]      Clear any prior sourceId flag
   * @param {boolean} [options.clearSort=true]        Clear the currently assigned sort order
   * @param {boolean} [options.clearFolder=false]     Clear the currently assigned folder
   * @param {boolean} [options.clearOwnership=true]   Clear document ownership
   * @param {boolean} [options.clearState=true]       Clear fields which store document state
   * @param {boolean} [options.keepId=false]          Retain the current Document id
   * @returns {object}                      A data object of cleaned data suitable for compendium import
   */
  toCompendium(pack, options) {
    const data = super.toCompendium(pack, options);
    // Foundry clears compendiumSource at export. Preserve proof from the original
    // document on the serialized copy, including direct core-pack copies. Explicit
    // clearFlags still means clear flags; never infer identity from display names.
    const identity = coreSkillId(this);
    if (identity && !options?.clearFlags) {
      data.flags = foundry.utils.duplicate(data.flags ?? {});
      data.flags[game.system.id] = {
        ...data.flags[game.system.id],
        coreSkillId: identity,
      };
    }

    const containerTypes = SystemUtils.getDocTypesFromMixin("container");
    // Return data if this is not a container object.
    if (!containerTypes.includes(this.type)) {
      return data;
    }

    // Get the data for all installed objects.
    const cprInstallTree = this.createInstalledObjectData();

    // Set the installed object data as a flag.
    // Note, if you ever change the name of `cprInstallTree` to something else,
    // you would have to change it in `createInstalledObjectData()` too.
    ContainerUtils.setInstallTreeFlag(this, cprInstallTree);
    data.flags = this.flags;

    // Update the item data with the new flags.
    return data;
  }

  /**
   * We override this so that when items with installed items are dragged
   * from one actor to another, the installed items get brought along as well.
   * Similarly to `toCompendium()` above, we package the installed item information
   * in Object form and store it in the flags of the original item. Then, using the
   * `createItem` hook we recursively create all the installed items from this data.
   *
   * @override
   * @param {Object} data - The data object extracted from a DataTransfer event
   * @param {Object} options - Additional options which affect drop data behavior
   * @returns {Promise<CPRItem>} - The resolved item
   */
  static async fromDropData(data, options) {
    const item = await super.fromDropData(data, options);

    // Return if not a container item or if this item doesn't have a parent.
    const containerTypes = SystemUtils.getDocTypesFromMixin("container");
    if (!containerTypes.includes(item.type) || !item.parent) {
      return item;
    }

    // Get the data for all installed objects.
    const cprInstallTree = item.createInstalledObjectData();

    // Set the installed object data as a flag.
    // Note, if you ever change the name of `cprInstallTree` to something else,
    // you would have to change it in `createInstalledObjectData()` too.
    ContainerUtils.setInstallTreeFlag(item, cprInstallTree);

    // Update the item with the new flags.
    await item.update({
      flags: item.flags,
    });

    return item;
  }

  /**
   * We override this function so that when items that have installed items in them are imported,
   * from JSON, they convert the data of their installed items in into world objects
   *
   * @override
   * @param {string} json          Raw JSON data to import
   * @returns {Promise<CPRItem>}   The updated Document instance
   */
  async importFromJSON(json) {
    // Import the item so that we can then manipulate it.
    const item = await super.importFromJSON(json);
    // Only manipulate the imported item if it contains installed item data.
    if (ContainerUtils.getInstallTreeFlag(item)) {
      // Recursively create installed items from the item data embedded in
      // `item.flags.cprInstallTree`
      return item.importInstalledToWorld(true);
    }

    // If item does not have embedded installed data, just return the item.
    return item;
  }

  /**
   * Generic item.doAction() method so any item can be called to
   * perform an action.  This can be easily extended in the
   * switch statement and adding additional methods for each item.
   * Prepatory work for
   * Click to Consume (Apply mods / effect / state change)
   * Opening Agent Dialog
   * Any calls to functions not related to rolls, triggered from actions.
   *
   * @param {Actor} actor - the actor (parent) associated with the item doing something
   * @param {*} actionAttributes - arbitrary data to control the action
   */
  doAction(actor, actionAttributes) {
    const itemType = this.type;
    switch (itemType) {
      case "cyberware": {
        return this._cyberwareAction(actor, actionAttributes);
      }
      case "itemUpgrade": {
        return this._itemUpgradeAction(actor, actionAttributes);
      }
      case "weapon": {
        return this._weaponAction(actor, actionAttributes);
      }
      case "ammo": {
        return this._ammoAction(actionAttributes);
      }
      default:
    }
    return Promise.resolve();
  }

  /**
   * Dispatcher for update-specific actions.
   *
   * @param {CPRActor} actor - who is performing the upgrade action?
   * @param {Object} actionAttributes - details from the event data about the action
   * @returns null for invalid actions
   */
  _itemUpgradeAction(actor, actionAttributes) {
    switch (this.system.type) {
      case "weapon": {
        if (this.system.modifiers.secondaryWeapon.configured) {
          return this._weaponAction(actor, actionAttributes);
        }
        break;
      }
      default:
    }
    return null;
  }

  /**
   * Pop up a confirmation dialog box when performing a roll. Depending on the type,
   * the fields may be changed in the form. Properties in the CPRRoll object may
   * be modified by the form answers, and that is what is returned.
   *
   * @param {CPRRoll} cprRoll
   * @returns {CPRRoll}
   */
  confirmRoll(cprRoll) {
    const itemType = this.type;
    const cprItemData = this.system;
    const localCprRoll = cprRoll;

    const hasLoadableTemplate = SystemUtils.hasMixin(itemType, "loadable");
    if (hasLoadableTemplate) {
      if (localCprRoll instanceof CPRRolls.CPRAttackRoll) {
        if (cprItemData.isRanged) {
          this.dischargeItem(localCprRoll);
          const ammoType = this._getLoadedAmmoProp("type");
          if (ammoType !== "undefined") {
            localCprRoll.rollCardExtraArgs.ammoType = ammoType;
          }
        }
      }
      if (localCprRoll instanceof CPRRolls.CPRDamageRoll) {
        if (localCprRoll.isAutofire) {
          localCprRoll.setAutofire();
        }
      }
    }
    return localCprRoll;
  }

  /**
   * Set whether the item is a favorite for the player, highlighting it in the UI/sheet
   */
  toggleFavorite() {
    this.update({ "system.favorite": !this.system.favorite });
  }

  /**
   * Dispatcher method for creating item-based rolls.
   *
   * @param {String} type - type of roll to be created
   * @param {CPRActor} actor - actor doing the roll
   * @param {Object} extraData - extra data about the roll to consider
   * @returns {CPRRoll} or null for invalid roll types
   */
  createRoll(type, actor, extraData = []) {
    switch (type) {
      case CPRRolls.rollTypes.SKILL: {
        return this._createSkillRoll(actor);
      }
      case CPRRolls.rollTypes.INTERFACEABILITY:
        return this._createInterfaceRoll(actor, extraData);
      case CPRRolls.rollTypes.ROLEABILITY: {
        return this._createRoleRoll(type, actor, extraData);
      }
      case CPRRolls.rollTypes.SUPPRESSIVE:
      case CPRRolls.rollTypes.AUTOFIRE:
      case CPRRolls.rollTypes.AIMED:
      case CPRRolls.rollTypes.ATTACK: {
        return this._createAttackRoll(type, actor);
      }
      case CPRRolls.rollTypes.DAMAGE: {
        const damageType = extraData.damageType ? extraData.damageType : type;
        return this._createDamageRoll(damageType, actor);
      }
      case CPRRolls.rollTypes.CYBERDECKPROGRAM: {
        return this._createCyberdeckRoll(actor, extraData);
      }
      default:
    }
    return null;
  }
}
