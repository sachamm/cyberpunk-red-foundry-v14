# Fork releases

This independent fork uses its own version numbers starting at **1.0.0**.
The internal system ID remains `cyberpunk-red-core` so existing worlds and assets
resolve. Foundry compatibility is declared separately in the system manifest;
this fork currently targets Foundry v14 only.

## Version policy

- `X.Y.Z` is a public fork release. Increment the patch for bug fixes, the minor
  for features or substantial content additions, and the major for breaking changes.
- `X.Y.Z-alpha.N`, `X.Y.Z-beta.N`, and `X.Y.Z-rc.N` are previews. The publisher
  also recognizes historical `X.Y.Z-v14.alpha.N`, `beta.N`, and `rc.N` tags.
- Upstream merges contribute to the next fork release according to their changes.
  Fork versions do not identify an upstream version or need to match its cadence.
- `tools/release/upstream.json` records the upstream repository, development
  baseline commit, and last merged upstream release. Both release archives include
  that record inside `build-info.json`, alongside the fork version and source commit.
  Update it when importing upstream code; never derive ancestry from the fork version.
- Data migration numbers are a separate sequence; version 1.0.0 uses migration 51.

The initial ancestry record identifies upstream development commit `3aa484e`,
which includes work toward 0.93.0. Its most recent ancestor release tag is `v0.92`.
It does not claim that upstream 0.93.0 has been released.

## Build and validate

Use Node 24:

```sh
npm ci
npm run lint
npm run test:unit
npm run prettier
npm run stylelint
npm run package:release -- 1.0.0
```

After editing Markdown, run Prettier and markdownlint on those files.
On Windows, Stylelint can be invoked directly to avoid the npm script's Unix
quoting. Unit tests may need a worktree-local temporary directory when the
sandbox's encoded temporary path interferes with fixture imports.

The release command ignores local Foundry paths and developer migration settings.
It builds into `dist/staging/cyberpunk-red-core` and writes four artifacts:

- `dist/release/system.json`: Foundry install manifest.
- `dist/release/cyberpunk-red-core-<version>.zip`: install archive, with the
  manifest at its root and compiled compendia.
- `dist/release/cyberpunk-red-core-<version>-source.zip`: corresponding GPL source.
- `dist/release/SHA256SUMS`: SHA-256 checksums for those three files.

Packaging checks archive integrity, manifest assets, Foundry compatibility, and
byte-for-byte preservation of required legal notices. The bundle retains upstream
credits, GPL text, third-party code and font licenses, and media/DLC notices.
`build-info.json` records whether the checkout is dirty. Publish from a clean tag.

The packaging workflow accepts independent and historical version tags. It uploads
build artifacts, and does not publish a release or run licensed Foundry tests.

## Validate and publish

1. Run relevant unit and licensed Foundry browser tests in isolated data folders.
   Check combat, netrunning, migrations, and canvas/DV rulers when affected.
2. Build the release ZIP and extract it into a separate test installation's
   `Data/systems/cyberpunk-red-core`. Launch a fresh world and run packaged checks.
   Test a backed-up real pre-v14 campaign when available; record if unavailable.
3. Record actual results and any remaining limits in
   `.github/release-notes/v<version>.md`. Earlier release results are historical,
   and must not be presented as validation of the current build.
4. Update `src/system.json` version and exact archive URL, move the Unreleased
   changelog entries under the version, and commit the reviewed changes.
5. Tag that clean commit as `v<version>`, build from it, and create a GitHub draft
   release. Upload all four artifacts and the matching release notes. Verify source
   commit, checksums, versions, license notices, and compatibility.
6. Publish a public version with prerelease disabled and mark it latest. Publish
   previews with prerelease enabled.
7. Download the uploaded assets and verify their checksums. Install the uploaded
   `system.json` in an isolated Foundry v14 instance and verify it launches.

Public manifests retain this permanent update URL:

```text
https://github.com/sachamm/cyberpunk-red-foundry-v14/releases/latest/download/system.json
```

Their archive URLs always point to the exact version tag. The old public
`0.93.0-v14.release.1` installation already uses this update channel, so its users
can update to 1.0.0 through Foundry. Preview manifests remain version-specific;
users must explicitly select a public manifest to join the public channel.
Foundry's comparator does not implement SemVer prerelease precedence: a preview
can sort above the final version with the same numeric parts. Do not rely on the
update control to move from a preview to that final version.

The automatic publisher accepts only named alpha, beta, and rc versions. Public
versions require the deliberate publication process above, including on workflow
dispatch. A push to `dev` does not automatically publish 1.0.0 or later public versions.

## Upstream sync

The existing daily Claude upstream task should follow upstream **release tags**
from the repository in `tools/release/upstream.json`, never automatically merge its
`dev` branch. The procedure in this section replaces the historical instruction
that compared upstream versions to the fork's version number.

1. Pull this fork first: `git fetch origin --prune --tags`, then work only from
   the fetched `origin/dev`, never a stale local checkout. Read this file,
   `CLAUDE.md`, and `tools/release/upstream.json` from `origin/dev`, and check for
   open pull requests and releases on `dev` that the sync must not duplicate.
   Fetch `origin` again before pushing or merging; if `dev` moved, merge it into
   the working branch and rerun the checks.
2. Fetch upstream release tags. Use `lastMergedRelease` in the ancestry record
   and Git ancestry to determine whether a release is new. Upstream patch tags can
   be cut from a release branch and forward-ported to its `dev`, so a tag's commit
   may not be an ancestor even when its changes are already in the fork. Never
   compare upstream tags with `src/system.json`'s fork version. Already-merged
   tags need no work.
3. Create a working branch from `origin/dev` and merge the new upstream release
   with a merge commit. Preserve fork features, Foundry compatibility, and legacy
   migration support. Never hand-edit the vendored `gulp/` subtree.
4. Update `tools/release/upstream.json` to the imported upstream version and full
   commit, including `lastMergedRelease`. Record already-covered release tags even
   when the existing development baseline contains all of their commits.
5. Run lint, formatting, unit tests, and packaging; run licensed browser tests when
   available and explicitly record when unavailable. Stop and report unresolved
   conflicts or failed checks.
6. Prepare a PR with an upstream-change summary and validation. Choose the next
   independent fork version by the changes, using an alpha/beta/rc suffix if a
   preview is appropriate. Never construct a fork version from the upstream tag.
7. Merge the reviewed PR. A committed preview version with matching release notes
   can use the `Publish prerelease` workflow; public versions follow manual publication.

## Compatibility limits

The local licensed test runtime is Foundry 14.370. Direct historical migration
starts at system 0.88.2 / data model 24. Use isolated data folders and back up
worlds before migration; migrated worlds must not be reopened with older system
or Foundry versions. Historical seeded fixtures do not substitute for a genuine
old-world export. Third-party module combinations require separate validation.
See each release's notes for checks actually completed and remaining gaps.
