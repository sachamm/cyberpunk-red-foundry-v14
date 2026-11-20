import { validateOverride } from "../system/overrides.js";

/**
 * NOTE: This was taken from 5e! Thanks to them.
 *
 * Data Model variant with some extra methods to support template mix-ins.
 *
 * **Note**: This uses some advanced Javascript techniques that are not necessary for most data models.
 *
 * Actor and Item types share schema fragments through reusable Data Model mixins. Duplicating those fragments
 * directly in every Document type would create unnecessary boilerplate.
 *
 * Each mixin defines a schema which is combined with the Document type's own schema via CPRSystemDataModel.mixin.
 * Document sub-types and their server-side sanitization fields are declared in system.json.
 */

export default class CPRSystemDataModel extends foundry.abstract.DataModel {
  /**
   * System type that this system data model represents (e.g. "character", "npc", "vehicle").
   * @type {string}
   */
  static _systemType;

  /* -------------------------------------------- */

  /**
   * Base templates used for construction.
   * @type {*[]}
   * @private
   */
  static _schemaTemplates = [];

  /* -------------------------------------------- */

  /**
   * A list of properties that should not be mixed-in to the final type.
   * @type {Set<string>}
   * @private
   */
  static _immiscible = new Set([
    "length",
    "mixed",
    "name",
    "prototype",
    "migrateData",
    "defineSchema",
    "mixinName",
  ]);

  /* -------------------------------------------- */

  /** @inheritdoc */
  static defineSchema(...args) {
    const schema = {};
    for (const template of this._schemaTemplates) {
      if (!template.defineSchema) {
        throw new Error(
          `Invalid CPR template mixin ${template} defined on class ${this.constructor}`,
        );
      }
      this.mergeSchema(schema, template.defineSchema(...args));
    }
    return schema;
  }

  /* -------------------------------------------- */

  /**
   * Merge two schema definitions together as well as possible.
   * @param {DataSchema} a  First schema that forms the basis for the merge. *Will be mutated.*
   * @param {DataSchema} b  Second schema that will be merged in, overwriting any non-mergeable properties.
   * @returns {DataSchema}  Fully merged schema.
   */
  static mergeSchema(a, b) {
    Object.assign(a, b);
    return a;
  }

  /* -------------------------------------------- */

  /** @inheritdoc */
  static migrateData(source) {
    for (const template of this._schemaTemplates) {
      template.migrateData?.(source);
    }
    return super.migrateData(source);
  }

  /* -------------------------------------------- */

  /**
   * Override validate function to suppress validation if migration is happening.
   *
   * @inheritdoc
   * @override
   */
  validate(options) {
    return validateOverride.call(this, options);
  }

  /* -------------------------------------------- */

  /**
   * Mix multiple templates with the base type.
   * @param {...*} templates            Template classes to mix.
   * @returns {typeof CPRSystemDataModel}  Final prepared type.
   */
  static mixin(...templates) {
    const CombinedCPRModel = class extends this {};
    Object.defineProperty(CombinedCPRModel, "_schemaTemplates", {
      value: Object.seal([...this._schemaTemplates, ...templates]),
      writable: false,
      configurable: false,
    });

    const mixinNames = [];
    for (const template of templates) {
      // Compile the mixin names into a single array.
      if (!template.mixinName) {
        throw new Error(
          `No mixinName property defined on template ${template.name}`,
        );
      }
      mixinNames.push(template.mixinName);

      // Take all static methods and fields from template and mix in to base class
      for (const [key, descriptor] of Object.entries(
        Object.getOwnPropertyDescriptors(template),
      )) {
        if (this._immiscible.has(key)) continue;
        Object.defineProperty(CombinedCPRModel, key, descriptor);
      }

      // Take all instance methods and fields from template and mix in to base class
      for (const [key, descriptor] of Object.entries(
        Object.getOwnPropertyDescriptors(template.prototype),
      )) {
        if (["constructor"].includes(key)) continue;
        Object.defineProperty(CombinedCPRModel.prototype, key, descriptor);
      }
    }

    // Define mixinNames on the base class.
    Object.defineProperty(CombinedCPRModel, "mixins", {
      value: Object.seal(mixinNames),
      writable: false,
      configurable: false,
    });

    return CombinedCPRModel;
  }
}
