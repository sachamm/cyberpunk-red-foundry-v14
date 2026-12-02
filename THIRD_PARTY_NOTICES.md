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

Game-icons assets and their derivatives retain
[CC BY 3.0](LICENSES/CC-BY-3.0.txt), with creators and source links recorded in
[CREDITS.md](CREDITS.md). SVG Repo and Noun Project assets must be read under
their individual source licenses; a generic provider credit does not relicense
them.

SolutionMaps' existing tile credit and permission statement is preserved in
`src/tiles/netarch/Credits.txt` (installed as `tiles/netarch/Credits.txt`).
Its statement is retained as received, without expanding the scope of the grant.

Some icon metadata conflicts with the source credits, and the scope of some
special artwork permissions for public forks still needs confirmation. These
notices document existing sources and grants; they are not a claim that those
outstanding provenance questions have been resolved.

## Outstanding release review

Before the first public release, review the unresolved source and permission
questions carried forward from the earlier audit:

- Reconcile the battery and grenade SVG metadata with their credited source
  icons, and complete individual creator and license records for Noun Project
  and SVG Repo assets where the current records are incomplete.
- Confirm that the grants for SolutionMaps maps and animated tiles, contributor
  backgrounds and artwork, and Q-Workshop/RTG branded dice cover redistribution
  in this public fork, its source archives, and derivatives. Existing credits
  record claimed permission; they do not establish its full scope.
- Review the package's naming, branding, and game-content summaries against
  the [RTG Homebrew Content Policy](https://rtalsoriangames.com/homebrew-content-policy/)
  and any applicable specific permission. The upstream GPL license does not
  answer these publisher-content questions.

These items remain open. The notice repairs in this release preparation do not
claim that all bundled media and publisher content have been cleared.
