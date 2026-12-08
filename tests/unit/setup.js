/**
 * Minimal Foundry-global shim for Tier-2 unit tests.
 *
 * Most of the system references Foundry globals that don't exist in bare Node.
 * This stubs only the thin slice that Foundry-light units touch at import or call
 * time — `game` (i18n/settings/system), `CONFIG`, `Hooks`, `foundry.utils`,
 * `foundry.applications`. Grow it as more modules come under test, but keep it
 * minimal and predictable: a unit that needs a lot of Foundry surface belongs in
 * the Playwright/live-Foundry layer, not here.
 */
globalThis.Hooks = {
  on() {},
  once() {},
  call() {},
  callAll() {},
};

globalThis.CONFIG = {};

globalThis.game = {
  system: { id: "cyberpunk-red-core" },
  settings: {
    get() {
      return false;
    },
    set() {},
    register() {},
  },
  i18n: {
    // Echo the key so Localize is deterministic; substitute {placeholders} for Format.
    localize: (key) => key,
    format: (key, data = {}) =>
      key.replace(/\{(\w+)\}/g, (_match, k) =>
        k in data ? String(data[k]) : `{${k}}`,
      ),
  },
};

globalThis.foundry = {
  utils: {
    mergeObject: (a, b) => ({ ...a, ...b }),
    duplicate: (o) => JSON.parse(JSON.stringify(o)),
    getProperty: (obj, key) =>
      key
        .split(".")
        .reduce((acc, part) => (acc == null ? undefined : acc[part]), obj),
    hasProperty: (obj, key) => {
      let curr = obj;
      for (const part of key.split(".")) {
        if (curr == null || typeof curr !== "object" || !(part in curr))
          return false;
        curr = curr[part];
      }
      return true;
    },
  },
  // The MigrationRunner import chain (migration-app.js, cpr-dialog.js) reads
  // these at module scope. Only HandlebarsApplicationMixin is actually called
  // (at class-definition time); the rest just need to exist so destructuring
  // does not throw.
  applications: {
    api: {
      ApplicationV2: class {},
      HandlebarsApplicationMixin: (base) => base,
    },
    handlebars: {},
  },
};
