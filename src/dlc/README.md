# Bundled Cyberpunk RED DLC

This directory bundles the content of the community
[Cyberpunk RED - DLC](https://gitlab.com/cyberpunk-red-team/fvtt-cyberpunk-red-dlc) module into this
Foundry v14 fork of the system, because the module has no Foundry v14 release yet. It is kept apart from
the core system so it can be removed in one step once the official module supports v14.

The import commit is recorded in [`SOURCE.json`](SOURCE.json).

## What is here

- `packs/` – the module's compendium YAML (Black Chrome, DLC, Elflines Online)
- `icons/`, `assets/` – the module's images, served from `systems/cyberpunk-red-core/dlc/`
- `babele/` – the module's translations, copied into the system's `babele/<lang>/` at build time
- `dlc.json` – the DLC packs and compendium folders, merged into `system.json` at build time
- `LICENCE.md`, `CREDITS.md` – the module's licence, credits and the R. Talsorian Games Homebrew
  Content Policy notice; these ship with the content and must stay with it

Paths in `CREDITS.md` such as `src/icons/…` refer to the upstream repository layout; here they live under
`src/dlc/icons/…`.

The only changes from upstream are that `modules/cyberpunk-red-dlc/…` paths and
`Compendium.cyberpunk-red-dlc.…` links now point inside this system, and Babele files are renamed to the
system's pack collection ids. Pack names are unchanged. A short list of broken links and image paths in the upstream data is corrected
on import (`UPSTREAM_FIXES` in `tools/dlc/import.mjs`). Compendium folder entries upstream lists without
a matching pack (`black-chrome_programs`, `black-chrome_rolltables`) are dropped.

## v12 legacy content

`legacy/` holds content that the v12 system (0.89.2) shipped but the standalone module no longer has:
the Hardened Enemies roll tables. They keep their v12 pack name (`dlc_hardened-enemies`) so links from v12
worlds still resolve, and appear in the "Cyberpunk RED: DLC" compendium folder. Regenerate with
`npm run dlc:import-legacy -- /path/to/fvtt-cyberpunk-red-core` (checked out at `v0.89.2`); a module
re-sync leaves `legacy/` alone.

## Existing worlds

Installing the bundle does not import any compendium documents into the world.
Existing world items and actor inventories remain copies with their original IDs,
names, quantities, stats, and customizations; no copies are deleted or deduplicated.

Data migration 51 updates references from the old module to the bundled system
content, including artwork, known compendium collection IDs, descriptions,
source UUIDs, embedded equipment, unlinked token actors, journals, roll tables,
macros, scenes, and world compendia. Locked world compendia are relocked afterward.
Running the migration again does not import or duplicate anything. Unknown module
pack IDs are left alone. Builds with `CPR_SKIP_DLC=1` leave external DLC references
unchanged; if such a world has already reached migration 51, rerun migration 51
after enabling the bundle.

If the standalone DLC module is also enabled, Foundry can display both sets of
compendia under different collection IDs. Disable that module to use the bundle
alone. Do not re-import existing world items just to update their paths: the
migration redirects them without replacing your customized copies.

## Build

`npx gulp build` includes the DLC automatically. `tools/dlc/dlc.mjs` merges `dlc.json` into the built
manifest and its `bundleDlc` task places the translations and licence files. `src/system.json` is not
edited. Build without the DLC with `CPR_SKIP_DLC=1 npx gulp build`.

## Re-sync from upstream

```sh
npm run dlc:import -- /path/to/fvtt-cyberpunk-red-dlc
```

Without a path, `repos.dlc` from `foundryconfig.json` is used. The script replaces this directory
(except this README) with the upstream checkout's content.

## Remove

When the official module supports Foundry v14:

1. Delete `src/dlc/`, `tools/dlc/`, `tests/unit/dlc-bundle.test.js` and
   `tests/playwright/items/dlc-compendia.spec.mjs`.
2. In `gulpfile.mjs`, remove the `tools/dlc/dlc.mjs` import, the `withDlc(...)` wrapper (use
   `GitHubConfig` directly as `Config`) and the `bundleDlc` task.
3. Remove the `dlc:import` and `dlc:import-legacy` scripts from `package.json` and `tools/dlc` from its `lint` script.

Before removing the bundle from an existing world, provide a reverse reference
migration to the standalone module. Existing copies retain their customized data,
but their images and links otherwise continue to point at
`systems/cyberpunk-red-core/dlc/…`. Re-importing copies is not a substitute for
migrating references and can create duplicates.
