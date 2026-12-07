# Core System for Foundry v14

An independent fork of Project Red's Cyberpunk RED Core system for **Foundry VTT v14**, maintained by Sacha.

[Releases](https://github.com/sachamm/cyberpunk-red-foundry-v14/releases) · [Report an issue](https://github.com/sachamm/cyberpunk-red-foundry-v14/issues) · [License](LICENCE.md)

> Disclaimer: Core System: for Cyberpunk RED (Foundry v14) is unofficial content provided under the [Homebrew Content Policy](https://rtalsoriangames.com/homebrew-content-policy/) of R. Talsorian Games and is not approved or endorsed by RTG. This content references materials that are the property of R. Talsorian Games and its licensees.

## Compatibility

Starting with 1.0.0, this fork uses independent version numbers: patch releases fix bugs, minor releases add features, and major releases introduce breaking changes. Upstream ancestry is recorded separately in release build metadata.

This system supports Foundry v14 only. It shares its ancestry and system ID with Project Red's system, but this fork's releases and support are maintained separately. Report fork issues here rather than to the upstream team.

Use a separate Foundry data folder and back up any existing worlds before testing migrations. The system ID is `cyberpunk-red-core`, so installing it replaces any existing system with that ID in the same data folder. Migrated worlds must not be opened with an older system or Foundry version.

### Foundry core-update compatibility preview

Because this fork keeps the `cyberpunk-red-core` system ID so existing worlds, compendiums, and third-party modules continue to work, Foundry's **Update Software → Preview Compatibility** dialog looks up `cyberpunk-red-core` in the official Foundry package catalog rather than reading this fork's GitHub manifest. As a result, Foundry's core-update preview may flag the system as incompatible using the upstream catalog's older version metadata even when this fork is installed.

Normal system updates in Foundry (**Game Systems → Update**) still read the installed GitHub manifest URL directly. Before updating Foundry core, check this repository's [GitHub releases](https://github.com/sachamm/cyberpunk-red-foundry-v14/releases) and back up your worlds rather than relying on the upstream catalog entry in Foundry's compatibility preview.

## Installing

Use this manifest URL for the public release channel:

```text
https://github.com/sachamm/cyberpunk-red-foundry-v14/releases/latest/download/system.json
```

1. In Foundry v14, open **Game Systems → Install System**.
2. Paste the URL into **Manifest URL** and install.
3. Create a new world using **Core System: for Cyberpunk RED (Foundry v14)**, or test a backed-up world in your separate data folder.
4. Use Foundry's system update control to receive later public releases.

The public channel tracks the latest non-prerelease. To select a specific version or test an alpha, choose a version from [GitHub releases](https://github.com/sachamm/cyberpunk-red-foundry-v14/releases) and copy its `system.json` asset URL. GitHub's `latest` route excludes prereleases. Public builds follow the public update channel; alpha builds retain version-specific manifests and require explicit upgrades.

## Migrating an older campaign

Direct system-data migration is supported from Cyberpunk RED **0.88.2 / data-model version 24** through the current model. A V12 staging server is not required for that starting point. Older system data remains unsupported.

1. Keep the original backup untouched and restore a copy of the complete world folder into a separate V14 user-data directory, with this fork installed.
2. Launch the copied world and allow Foundry to finish its core migration. Sign in as a GM and complete the Cyberpunk RED migration wizard.
3. Reload the world and verify characters, loaded ammunition, installed cyberware, role abilities, and independent scene tokens before using the campaign for play.

The migration preserves document IDs and converts legacy installation UUIDs and loaded-ammo references. Serialized equipment inside installation-tree flags is migrated recursively. Missing base actors on existing scene tokens cannot be reconstructed by the system migration; their token records remain in the world. Media hosted on Forge or stored outside the world backup must remain accessible or be transferred separately.

## Release Notes

Find version-specific notes and downloads on the [GitHub releases page](https://github.com/sachamm/cyberpunk-red-foundry-v14/releases). Development history is recorded in [CHANGELOG.md](CHANGELOG.md).

## Bugs and Contributions

Anyone with a GitHub account can [report a bug](https://github.com/sachamm/cyberpunk-red-foundry-v14/issues/new?template=bug-report.yml) or [request a feature](https://github.com/sachamm/cyberpunk-red-foundry-v14/issues/new?template=feature-request.yml). Search the [issue tracker](https://github.com/sachamm/cyberpunk-red-foundry-v14/issues) first; add useful details to an existing report when it describes the same problem.

The bug form asks for Foundry and system versions, steps to reproduce, expected and actual results, and module information. Screenshots and browser-console errors help. You do not need to diagnose or fix the code. See [CONTRIBUTING.md](CONTRIBUTING.md) for reporting and contribution guidance.

Contributions can be submitted as [pull requests](https://github.com/sachamm/cyberpunk-red-foundry-v14/pulls). See the [AI contribution policy](AI_POLICY.md) and [build and release instructions](RELEASING.md).

## Credits and License

The system code is distributed under [GPL-3.0-only](LICENCE.md), retaining the upstream license. This fork includes modifications for Foundry v14 and legacy-world migration. See [CHANGELOG.md](CHANGELOG.md) for version history and [RELEASING.md](RELEASING.md) for the release process.

Fonts, artwork, game content, and incorporated third-party material retain their own terms. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), the bundled `LICENSES/` directory, and [CREDITS.md](CREDITS.md). The GPL code license does not grant rights to RTG's trademarks or game material. Release downloads include corresponding source and license notices.

## GitHub task tracking

Use [the backlog issue index](.github/BACKLOG_ISSUES.md) to find existing work and its original source entries. GitHub issues track ownership and execution status; search open and closed issues before opening a duplicate.
