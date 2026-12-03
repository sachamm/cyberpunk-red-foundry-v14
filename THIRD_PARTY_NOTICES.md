# Third-party notices

The system code is distributed under [GPL version 3](LICENCE.md).
Fonts, artwork, game content, and incorporated third-party material retain their
respective terms. The code license does not grant rights in RTG's property or
turn separately licensed media into GPL material. See [CREDITS.md](CREDITS.md)
for the asset sources and the RTG homebrew disclaimer.

Source paths below start with `src/`; installed packages omit that prefix.
The license texts in `LICENSES/` and the tile credits are included verbatim in
both build output and release archives.

## Fonts

| Files                          | Copyright notice                          | License                                |
| ------------------------------ | ----------------------------------------- | -------------------------------------- |
| `src/fonts/Jost-*.ttf`         | Copyright 2020 The Jost Project Authors   | [OFL 1.1](LICENSES/jost-OFL-1.1.txt)   |
| `src/fonts/Rubik*.ttf`         | Copyright 2015 The Rubik Project Authors  | [OFL 1.1](LICENSES/rubik-OFL-1.1.txt)  |
| `src/fonts/Tektur-Regular.ttf` | Copyright 2023 The Tektur Project Authors | [OFL 1.1](LICENSES/tektur-OFL-1.1.txt) |

The notices match the bundled fonts' embedded copyright records. Complete
family notices were obtained from the Google Fonts repositories for
[Jost](https://github.com/google/fonts/blob/main/ofl/jost/OFL.txt),
[Rubik](https://github.com/google/fonts/blob/main/ofl/rubik/OFL.txt), and
[Tektur](https://github.com/google/fonts/blob/main/ofl/tektur/OFL.txt).
The fonts remain under OFL 1.1.

## Incorporated code and styles

- `src/modules/utils/cpr-dv.js` and `src/modules/canvas/cpr-dv-hover.js` adapt
  Diwako's CPRED Additions
  [`scripts/dvDisplay.js`](https://github.com/diwako/foundry-cyberpunk-red-core-additions/blob/59eea7a464ead79a308dadb11957874ba29c3326/scripts/dvDisplay.js)
  and [`scripts/utils.js`](https://github.com/diwako/foundry-cyberpunk-red-core-additions/blob/59eea7a464ead79a308dadb11957874ba29c3326/scripts/utils.js).
  Copyright (c) 2023 diwako. The complete upstream
  [MIT notice](LICENSES/diwako-cpred-additions-MIT.txt) accompanies the adaptation.
  Changes use Foundry v14 hooks and text rendering, the current combatant,
  ownership and visibility checks, current weapon/cyberware/attachment getters,
  shared DV range lookup, and cancellation of stale asynchronous lookups.
- Portions of `src/modules/datamodels/system-data-model.js`,
  `src/modules/cpr-active-effect.js`, and `src/modules/actor/cpr-actor.js`
  adapt the [D&D5e system](https://github.com/foundryvtt/dnd5e).
  Copyright 2021 Andrew Clayton; the [MIT notice](LICENSES/dnd5e-MIT.txt)
  accompanies those adapted portions. The adaptations integrate CPR data models,
  effects, and actor behavior; they are not unmodified D&D5e source files.
- `src/css/compatability/foundry/pause-animation.css` adapts Matt Gross's
  [Cyberpunk-Style Glitch Walkthrough](https://codepen.io/mattgrosswork/pen/VwprebG).
  The [MIT notice](LICENSES/codepen-glitch-MIT.txt) preserves the named author and
  source under [CodePen's public-Pen license](https://blog.codepen.io/documentation/licensing/).
  The adaptation changes selectors, typography, colors, and animation for the
  Foundry pause interface. The retrieved page does not specify a copyright year.
- `getPrototypeChain` in `src/modules/utils/cpr-systemUtils.js` adapts
  [Julian Gong's Stack Overflow answer](https://stackoverflow.com/a/70089208),
  first published on 23 November 2021 under
  [CC BY-SA 4.0](LICENSES/CC-BY-SA-4.0.txt).
  The adaptation uses `Object.getPrototypeOf`, excludes the `Object` prototype
  and null, and returns constructor names rather than prototype objects.
  The integrated adaptation is distributed under GPLv3 using the
  [CC BY-SA 4.0 compatibility mechanism](https://creativecommons.org/compatible-licenses/);
  the original answer retains its CC BY-SA 4.0 license.
- `src/modules/entity-factory.js` credits the
  [Burning Wheel system](https://github.com/StasTserk/foundry-burningwheel) for its
  proxy factory design. Its published license is GPLv3; the included GPL text
  applies to the incorporated GPL material.
- Chat-message code credits the GPLv3
  [Chat Message Accessibility Indicators module](https://github.com/schultzcole/FVTT-Chat-Message-Accessibility-Indicators).
- `src/css/elements/fonts.css` credits
  [Jost's font stylesheet](https://indestructibletype.com/fonts/Jost.css).
  Keep the Jost font-software notice above with the font distribution.

The existing PF2e inspiration credit in `src/modules/utils/Progress.js` is
preserved. Inspiration alone does not establish that protected code was copied;
any further copied-source attribution must identify the actual source version.

## Images, icons, and animated maps

The source-page review dated 2 December 2026 is recorded in
[ICON_ATTRIBUTIONS.md](ICON_ATTRIBUTIONS.md), matched to the asset paths in
[CREDITS.md](CREDITS.md). It identifies all 35 linked Noun Project creators,
including two legacy `term` URLs. The review retrieved all 179 source pages
still referenced after the replacements below. Seven unavailable SVG Repo
sources and two ambiguous source-license records were removed from the current
asset inputs by replacing the 13 affected composite icons.

Additional incorporated icon notices:

- The `Edit Mask` portions of `nasal_filters.svg` and
  `antismog_breathing_mask.svg` come from css.gg. The icons entered upstream in 2021. The preserved [2019 MIT grant](LICENSES/cssgg-MIT.txt) is taken from
  [the source repository's original license commit](https://github.com/astrit/css.gg/blob/a99539a934b6b53f367ffa6ac1aa6221f879e08e/LICENSE).
  The current css.gg license changed in 2024; it is not substituted for that
  historical grant.
- The Remix Design `Surgical Mask` portions of the mask
  icons retain [Apache 2.0](LICENSES/remix-Apache-2.0.txt), preserved from
  [RemixIcon 2.5.0](https://github.com/Remix-Design/RemixIcon/blob/v2.5.0/License).
- The Carbon Design `Skill Level Advanced` portion of `skill_chip.svg` retains
  [the IBM Apache notice](LICENSES/carbon-Apache-2.0.txt), from
  [Carbon's license](https://github.com/carbon-design-system/carbon/blob/main/LICENSE).
- Font Awesome shapes identified in the source table retain
  [CC BY 4.0](LICENSES/CC-BY-4.0.txt) and the
  [Font Awesome Free notice](LICENSES/fontawesome.txt), preserved from
  [version 5.15.4](https://github.com/FortAwesome/Font-Awesome/blob/5.15.4/LICENSE.txt).
- SVG Repo's default-license inputs retain their
  [provider license terms](LICENSES/SVG-Repo.txt). They are incorporated into
  the system, rather than offered as an independent stock-icon service.

Game-icons assets and their derivatives retain
[CC BY 3.0](LICENSES/CC-BY-3.0.txt), with creators and source links recorded in
[CREDITS.md](CREDITS.md). SVG Repo and Noun Project assets must be read under
their individual source licenses; a generic provider credit does not relicense
them.

The current scene maps, blank NET backgrounds, static NET tiles, and animated
NET tiles use original geometric fork artwork. Their source generator is
`tools/release/generate-netarch-art.mjs`. The three interface images and 13
replacement icons are generated by `tools/release/generate-fork-art.mjs`.
These generators read no previous media. Their code and the new artwork are
distributed under GPL-3.0-only. Source archives include both generators.
`tiles/netarch/Credits.txt` identifies the current artwork rather than applying
an old artist permission statement to new images.

### Branded dice permission record

[Upstream merge request 1341](https://gitlab.com/cyberpunk-red-team/fvtt-cyberpunk-red-core/-/merge_requests/1341)
records permission from J Gray at RTG and Anna Gajowka at Q-Workshop for the
branded dice. The reported conditions are that the electronic dice are free,
used with Foundry, and credited with a link to
[Q-Workshop's store](https://q-workshop.com). This free Foundry-system fork
retains those conditions and the existing store attribution. This is a
specific permission record for those dice, not a general RTG artwork or
trademark license. The record is upstream's published account of permission;
the original correspondence has not been independently obtained.

### Historical artwork records

[Merge request 356](https://gitlab.com/cyberpunk-red-team/fvtt-cyberpunk-red-core/-/merge_requests/356)
identifies SolutionMaps as the provider of the NET architecture artwork.
The bundled tile credit states permission for inclusion with the system; it
does not state a general license for independent reuse of the maps or tiles.
[Merge request 904](https://gitlab.com/cyberpunk-red-team/fvtt-cyberpunk-red-core/-/merge_requests/904)
records the background and header images as given by RSWizi, followed by an
[export correction in merge request 914](https://gitlab.com/cyberpunk-red-team/fvtt-cyberpunk-red-core/-/merge_requests/914).
Those records establish provenance. They do not supply a separate RTG-logo
authorization or expand the artist's permission into a general media license.

The release candidate replaces the SolutionMaps media and the three RSWizi
interface images. The previous images and their permissions are not relicensed
by this change and are not included in the current install or source ZIP. The
existing filenames are retained so scene, tile, and package references resolve.

## Release review resolution

| Earlier finding                                  | Resolution in this candidate                                                                                                                                           |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missing font and incorporated-code notices       | Full notices are bundled and checked byte for byte in the install ZIP.                                                                                                 |
| Missing icon creators and source-license records | All retained linked Noun Project and SVG Repo pages were reviewed; the source table and specific MIT, Apache, and CC notices are bundled.                              |
| Battery/grenade metadata conflicts               | Unrelated Round Shot template metadata was replaced with the credited source and upstream redesign record. No geometry was changed by that metadata repair.            |
| Unavailable or ambiguous icon source terms       | The 13 affected icons were replaced with original geometric SVGs, retaining their filenames.                                                                           |
| Artwork and logo permission scope                | Backgrounds, sample maps, NET backgrounds, all 34 static NET tiles and their animated equivalents, and scene thumbnails were replaced with generated original artwork. |
| Branded dice                                     | The specific upstream permission record and its free/Foundry/store-attribution conditions are preserved above.                                                         |
| Publisher naming                                 | The package title is a generic main title with a descriptive game subtitle; the unofficial-content disclaimer is retained.                                             |

## Publisher content boundary

This is a free Foundry implementation using character-sheet automation and
limited item/rule summaries under the
[RTG Homebrew Content Policy](https://rtalsoriangames.com/homebrew-content-policy/).
It does not convey ownership of RTG's rules, names, or trademarks. The code GPL
does not relicense publisher-owned content or the specially permitted dice.

A structural review found 703 English item descriptions, with the longest at
108 whitespace-delimited words after removing HTML, and no Actor compendium
entries. The longest entries were reviewed as functional VTT summaries. This
is not an exhaustive comparison with the rulebook, which was not available
for that comparison. Future data changes must stay within the policy's VTT
summary limits and must not introduce book artwork, copied prose, or full
published NPC/monster stat blocks.
