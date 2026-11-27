/**
 * Stand-in for the gulp-generated devMode module (see gulp/build.mjs), which
 * does not exist in src/. Aliased in via vitest.config.js for unit tests that
 * import the MigrationRunner chain; nothing on the class-selection path reads
 * any of it, so an empty shape is enough.
 */
export default { migrations: {} };
