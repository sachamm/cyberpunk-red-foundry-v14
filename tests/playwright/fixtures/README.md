# Migration Fixtures

## Introduction

Real community-provided worlds are downloaded and placed in this directory
during a CI run. They are acted upon by

`tests/playwright/migrate/community-world-upgrade.spec.mjs`

... to exercise a migration path from 0.92.4 (the latest on Foundry 12) to
0.93.0. The ideal worlds here are long-living and well-lived-in, the more
customized (within reason and within the UI), the better.

A second, fully deterministic fixture for per-script coverage is generated on
demand from the committed fixture docs in this directory — see
[Synthetic coverage world](#synthetic-coverage-world).

The zips are **not** committed — `.playwright/` is gitignored. They are hosted
as GitLab Secure Files on the core project:

## Current fixtures

| File                              | Secure file ID | dataModelVersion stamp                       | Role in the spec                                                                                                                                                                                                          |
| --------------------------------- | -------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hope-reborn-trimmed.zip`         | 3556432        | `"40"` (numeric string)                      | Happy path: stamped world, exercises migrations 041–050 and the click-and-hold confirm. Passes even before the stamp fix.                                                                                                 |
| `chromehorizon-trimmed.zip`       | 3556431        | `"newCprWorld"` (stringified)                | Lost-stamp regression: no migration ever completed on this world, so pre-fix the migration dialog never appears and the test fails at the confirm-button wait.                                                            |
| `shadowrun-red-little-europe.zip` | 3556462        | key absent (runtime default `"newCprWorld"`) | Third stamp shape: created on v0.92.1 (dm37, below the assumed floor). No Medtech role item, so migration 038 is a no-op on its data and the below-floor gap is not observable here. Kept untrimmed (fits under the cap). |

Each archive contains a single top-level folder matching the world id, with
`world.json` `coreVersion` 12.343 and `systemVersion` v0.92.4 — except
`shadowrun-red-little-europe`, which was created on v0.92.1 and is kept
untrimmed because it fits under the secure-file cap.

## Fetching locally

If you want to fetch them locally, run this command:

```sh
glab securefile download --all --output-dir .playwright/fixtures
```

... or individually:

`glab securefile download 3556432 --output-dir .playwright/fixtures`

`glab` verifies the sha256 checksum by default.

## Trim policy

The maximum size of a secure file in gitlab is 5mb. To get under that
threshold, there is an algorithm for trimming them down to the parts
the CI tests need. From each world we can drop a lot of pieces without an
effect: fog of war, chat messages, journal entries, macros, roll tables,
playlists, cards, and combats. We keep: actors, items, scenes that fit, and the
world's compendium packs.

## Synthetic coverage world

`tests/playwright/migrate/synthetic-migration-coverage.spec.mjs` runs a second,
fully deterministic fixture: `synthetic-migration-coverage.zip`. Unlike the
community worlds above, it is **not committed** — the spec generates it on
demand in `beforeAll` via `tools/playwright/bin/build-synthetic-world.mjs`
from the committed fixture docs (`previous-version-fixtures.json`) and writes
it to `.playwright/fixtures/` (gitignored). A failed build fails the spec
loudly, and cprc-cicd publishes the generated zip as a test-browser artifact.

Unlike the community worlds above, its job is to exercise **every** migration
script in the supported upgrade range — 035–050 — with at least one impacted
object per script, including 035–037, which a lost-stamp world (assumed floor 38) never reaches. The world is stamped `dataModelVersion "34"` (the minimum
supported data model), so a single migration pass runs the full range; every
document is pre-stamped `{current: 33, previous: "24"}`, so no document is
skipped as already migrated.

### Contents

Five actors (V plus one blackIce, container, demon, and mook — every actor
type a script in range migrates) and 16 items covering every item type an
impacted script touches. The documents are committed fixture input
(`previous-version-fixtures.json`), already in the pre-migration shapes the
coverage table below describes; the cyberdeck carries a nested
`cprInstallTree` to exercise migration 041 (variant used in MR !1741). After
the first launch the world carries a sixth actor:
the Black ICE template that the system auto-creates (random id, identified by
type and name in the spec). V's three embedded items are stored in the
`actors.items` sublevel like any real Foundry world.

### Generating and rebuilding

The zip is generated by `tools/playwright/bin/build-synthetic-world.mjs`:

```sh
npm run build:synthetic-fixture
```

This writes `.playwright/fixtures/synthetic-migration-coverage.zip` for manual
inspection (the spec itself regenerates it on every run). The output is
byte-stable — zip entry timestamps are pinned and LevelDB's timestamped info
log is dropped — so repeated builds produce identical archives. Rebuild after
changing the generator or the fixture JSON (a spec assertion may depend on
any document's pre-migration shape).

### Per-script coverage

| Script                                 | Impacted fixture document(s)                                                                                | Post-migration assertion                                                                                                                                                                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `035-set-weapon-skill`                 | Stun Gun — top-level weapon with no `weaponSkill`                                                           | `system.weaponSkill` is `"Handgun"`                                                                                                                                                                                                         |
| `036-correct-allowed-types`            | Cyberdeck — `installedItems.allowedTypes` contains `"programs"`                                             | flattened `allowedTypes` contains `"program"` and `"itemUpgrade"`, no longer `"programs"` (the nested-vs-flat shape differs between dev and MR !1741, so the spec asserts on the flattened set)                                             |
| `037-remove-invalid-upgrates`          | V's embedded Stun Gun — installed list carries a dangling `DanglingUpgrade0`                                | the list is reduced to the resolvable ammo id                                                                                                                                                                                               |
| `038-update-medtech-role`              | Medtech role — Medical Tech (rank 3), Surgery (rank 4)                                                      | exactly three abilities: Medical Tech Skill (rank 3, tech roll), Surgery Skill (rank 4, ×0.25), derived Surgery (rank 2, no roll)                                                                                                           |
| `039-split-packs`                      | V's notes — upgrade UUID `ajAbsPsSmQxsBbKn`                                                                 | repointed to `cyberpunk-red-dlc.dlc_upgrades`; an unknown id (`BrandedWeapon0`) is left untouched                                                                                                                                           |
| `040-ammo-icons`                       | Heavy Pistol (Rubber) — `.png` icon                                                                         | the icon becomes `.svg`                                                                                                                                                                                                                     |
| `041-remove-unused-install-flag`       | Cyberdeck — install tree in both flag locations, one level nested                                           | the legacy top-level `flags.cprInstallTree` is removed; the system-scoped tree is kept with entries stamped `{previous: 34, current: 50}`; the nested program is reachable through the system-scoped copy, which 041 never touches          |
| `042-add-damage-crit-config`           | Stun Gun (non-crit weapon), Heavy Pistol (Rubber) (non-crit ammo)                                           | `damageCrit {threshold: 0, count: 0, bonus: 5}`; `overrides.crit {override: true, threshold: 0, count: 0, bonus: 5}`                                                                                                                        |
| `043-ignored-by-browser`               | "A Box Bound Tightly in Rope" — loot-box gear                                                               | `system.ignoredByBrowser` is `true`                                                                                                                                                                                                         |
| `044-source-to-sources`                | all 16 items — each carries a single `system.source`                                                        | `sources: [{book, page}]`, `source` removed                                                                                                                                                                                                 |
| `045-relink-cyberweapon-icons`         | Wolver — `cyberweapons/` icon                                                                               | the icon is repointed to `cyberware/wolvers.svg`                                                                                                                                                                                            |
| `046-relink-dlc-content`               | Cold-Weather Jacket Lining (spinning_your_wheels icon), V's notes (branded-weapon UUID)                     | the icon is repointed to `upgrades/`; the pack is relinked to `cyberpunk-red-dlc.dlc_weapons`                                                                                                                                               |
| `047-update-role-icons`                | Tech and Medtech roles — default role icon                                                                  | unique role icons (`roles/tech.svg`, `roles/medtech.svg`)                                                                                                                                                                                   |
| `048-correct-icon-spelling`            | Metalgear — `tactile_boot.svg`                                                                              | the icon is corrected to `tactile_boost.svg`                                                                                                                                                                                                |
| `049-clothing-upgrade-effects`         | Cold-Weather Jacket Lining — legacy cool + Wardrobe & Style modifiers; Asia Pop Bottoms as negative control | the legacy modifiers are preserved under `flags[systemId].legacyClothingModifiers`, removed from `system.modifiers`, and converted into one transferring ADD-mode effect with two changes; the bottoms stay untouched (no flag, no effects) |
| `050-reconfigure-tech-maker-abilities` | Tech role — four Expertise abilities in the old varying-skill shape                                         | each becomes a situational bonus granting the seven Maker skills; user-set ranks are preserved; only Field Expertise is on by default                                                                                                       |

World level: every top-level document (the 21 fixture documents plus the
system-created Black ICE template actor) is stamped `{previous: 34, current:
50}` after migration, and no second migration dialog is offered when the world
is relaunched.

## Adding a new community world

If you want to add more worlds, follow these steps.

1. Copy the original archive into a scratch directory — never work on the
   original file.
2. Characterize it: unzip, read `world.json` (`coreVersion`, `systemVersion`),
   and dump the settings LevelDB to find the stored `dataModelVersion` value
   and its exact shape. Record the finding here.
3. Trim per the policy above and re-zip with a single top-level folder named
   after the world id. Keep it under 5 MB.
4. Smoke-test: import the zip into an isolated data dir, boot Foundry v13 +
   the current system build, and confirm the world launches (and, ideally,
   that migration behaves as expected for its stamp).
5. Upload the zip as a Secure File on the core project (no expiry) and add a
   row to the table above with its ID and stamp.
6. Add the fixture to `FIXTURES` in
   `tests/playwright/migrate/community-world-upgrade.spec.mjs`. Order matters:
   happy-path fixtures first, regression cases last (serial mode stops at the
   first failure).
