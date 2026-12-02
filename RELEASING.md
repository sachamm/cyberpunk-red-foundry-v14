# Foundry v14 fork releases

This is an independent fork of Project Red's system. The internal
system ID remains `cyberpunk-red-core` so existing worlds and assets resolve.
It replaces the upstream system installation; keep a separate Foundry data
folder and a backup of any world before testing migrations. Migrated worlds
must not be opened with an older system or Foundry version.

## Build

Use Node 24 and run:

```sh
npm ci
npm run lint
npm run test:unit
npm run prettier
npm run stylelint
npm run package:release -- 0.93.0-v14.release.1
```

The release command ignores local Foundry paths and developer migration
settings. It builds only into `dist/staging/cyberpunk-red-core` and writes:

- `dist/release/system.json`: Foundry install manifest.
- `dist/release/cyberpunk-red-core-<version>.zip`: install archive, with
  `system.json` at its root and compiled compendia.
- `dist/release/cyberpunk-red-core-<version>-source.zip`: corresponding source,
  including local uncommitted changes, for GPL distribution.
- `dist/release/SHA256SUMS`: SHA-256 checksums for all three artifacts.

The package includes upstream credits, GPL text, third-party notices, full font
and incorporated-code licenses, and tile credits. The packager verifies that
required legal notices reach the install archive byte for byte. `build-info.json` records
its source commit and whether it contains uncommitted changes. Public builds
should come from a clean tagged checkout. The GitHub packaging workflow builds
and uploads these artifacts on manual dispatch or a `v*-v14.*` tag. It does not
publish a release and does not run licensed Foundry browser tests.

## Prepare the first public release

The proposed version is **0.93.0-v14.release.1**, the first non-alpha release of this
fork. "Public release" describes this fork's distribution channel; it does not
mean official RTG or Project Red approval. The `-v14.release.1` suffix identifies the
fork build; GitHub's prerelease flag controls the public update channel.
Foundry compares dotted version labels as text, so `release.1` sorts after
`alpha.4`; shortening the suffix to `v14.1` would sort behind the alpha series.

Before publication:

- Run the checks above and record their actual results in
  `.github/release-notes/v0.93.0-v14.release.1.md`.
- Complete the licensed browser and packaged-install checks below. Do not carry
  forward an earlier release's test results as validation of this build.
- Review the replacement artwork and the completed finding-by-finding record in
  `THIRD_PARTY_NOTICES.md`. The candidate replaces uncertain media, preserves
  source-specific icon licenses, and retains the documented conditions for the
  branded dice. Do not restore earlier media without an appropriate rights basis.
- Confirm GitHub Issues is enabled. The repository is public, so reporters need
  a GitHub account but no collaborator invitation. Merge `.github/ISSUE_TEMPLATE/`
  into the default branch (`dev`) to make the forms available; preview both forms
  from **Issues → New issue** after integration.
- Review the repository description in GitHub settings: replace the old
  "work in progress; not yet verified" description when release validation is
  complete. Repository visibility and access do not need to change.

## Validate and publish deliberately

1. Run the browser suite against licensed Foundry 14 using the isolated test
   instance. Check combat, netrunning, migrations and the canvas/DV ruler.
2. Build the release archive. Extract it to a separate test data folder's
   `Data/systems/cyberpunk-red-core`, then launch a fresh world with Foundry 14.
3. Test a backed-up real pre-v14 campaign. Historical seeded fixtures cover
   migrations but do not substitute for a genuine old-world export.
4. Commit the reviewed source and tag the exact version as `v<version>`.
   Confirm that no unrelated changes are included.
5. Build from that clean tag and create a GitHub **draft release**. Upload all
   four files from `dist/release` and use the matching release-notes file.
   Review its version, source commit, asset names, compatibility limits, and
   test results before publishing. For `0.93.0-v14.release.1`, clear **Set as a
   pre-release** and select **Set as the latest release** at publication.
   For `alpha`, `beta`, or `rc` builds, set the prerelease flag instead.
6. Install from the uploaded `system.json` URL in a fresh isolated Foundry 14
   instance and verify the downloaded package launches.

Public versions use `X.Y.Z-v14.release.N`. Their `manifest` field points at
`https://github.com/sachamm/cyberpunk-red-foundry-v14/releases/latest/download/system.json`,
while `download` always points at the exact tagged ZIP. The public channel does
not resolve until the first non-prerelease is published. Alpha, beta, and rc
manifests remain version-specific because GitHub's `latest` route excludes
prereleases; upgrading between those builds requires an explicit manifest URL.

The automatic publisher accepts only `X.Y.Z-v14.alpha.N`, `beta.N`, and `rc.N`.
It skips public release versions, including on manual workflow dispatch.
Merging this preparation branch must not publish the first public release.

## Current validation limits

The local test runtime is Foundry 14.370. Tests have covered historical item
fixtures, full migration wizard execution, token state and compendia, active
effects, actor creation, roll cards, combat initiative and turn progression,
Interface and program rolls, rez controls, and the real canvas/DV ruler. A real
pre-v14 campaign export and third-party module combinations remain unverified.
On 2 December 2026, the packaged-build browser suite and focused reruns
provided passing coverage for all 554 original cases. Three additional release
media tests passed, giving 557 distinct cases with passing coverage. Six final
package smoke checks covered Black ICE, compendium headers, media playback,
and static/animated NET scene generation with DV variants. All 91 replacement
images and videos were decoded or played from the installed package.

The original full run exposed an obsolete compendium popout selector and a
combat test that left an encounter active. Focused reruns fixed those test
issues and a false assumption that RED-die initiative cannot be negative. No
gameplay-code change was needed. Unit tests (235), ESLint (five existing TODO
warnings), Prettier, Stylelint, and changed Markdown checks passed.

Windows unit checks used an ignored worktree-local temporary directory;
Stylelint ran directly to avoid Unix quoting in the npm script. Browser checks
used isolated data directories, ephemeral worlds, and distinct localhost ports.
They did not use live campaign data.

## Automated daily upstream sync

A scheduled Claude task runs this every morning (Pacific time). It follows
upstream **release tags** from
`https://gitlab.com/cyberpunk-red-team/fvtt-cyberpunk-red-core.git`, never its
`dev` branch, so unreleased upstream work stays out of fork releases. It does
nothing on days without a new upstream release.

The fork was built on upstream `dev` during 0.93 development, so it already
contains upstream commits through `3aa484e` that are not yet in any upstream
release. They will be covered once upstream tags 0.93.

1. Fetch upstream tags. Take the highest `v*` tag by version (`v0.93` reads as
   `0.93.0`). Stop if it is not newer than the fork's base version, the part of
   `src/system.json`'s `version` before `-v14` (currently `0.93.0`), or if its
   commit is already in `origin/dev`.
2. On a working branch from `origin/dev`, run `git merge --no-ff <tag>` with
   the message `Merge upstream release <tag>` and a body summarising what the
   release adds. Resolve only conflicts whose correct outcome is clear, keeping
   Foundry v14 compatibility and direct legacy migration support. Never edit
   `gulp/` by hand; take upstream's subtree changes as they are.
3. Run `npm ci`, `npm run lint`, `npm run prettier`, `npm run stylelint`,
   `npm run test:unit` and `npm run package:release -- <version>`. All must
   pass. The licensed Foundry browser suite cannot run in the cloud and is
   recorded as not run.
4. The new version is `<upstream version>-v14.alpha.1`. Add a
   `release: prepare v<version>` commit. Set `version`, `manifest` and
   `download` in `src/system.json` and the example in this file. Move the
   `Unreleased` changelog entries and a summary of the upstream release under
   `## Version <version>`. Write `.github/release-notes/v<version>.md` in the
   shape of earlier release notes: heading `# Foundry v14 Alpha <n>`, changes,
   validation actually run, installation, compatibility and limits, and
   downloads.
5. Open a pull request to `dev`, merge it with a merge commit, and let the
   `Publish v14 prerelease` workflow build, tag and publish the prerelease.
   Check that the workflow passed and the release has all four assets.

The task stops and reports instead of pushing when a conflict is not clearly
resolvable or any check fails. Fork-only fixes between upstream releases are
released by hand with the process above.
