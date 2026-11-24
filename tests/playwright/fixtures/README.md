# Migration Fixtures

## Introduction

Real community-provided worlds are downloaded and placed in this directory
during a CI run. They are acted upon by

`tests/playwright/migrate/community-world-upgrade.spec.mjs`

... to exercise a migration path from 0.92.4 (the latest on Foundry 12) to
0.93.0. The ideal worlds here are long-living and well-lived-in, the more
customized (within reason and within the UI), the better.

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
duplicated here.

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
