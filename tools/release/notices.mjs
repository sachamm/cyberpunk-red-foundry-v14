import fs from "node:fs";
import path from "node:path";

// Source and installed paths differ only for assets below src/.
export const LEGAL_NOTICE_FILES = [
  ["LICENCE.md", "LICENCE.md"],
  ["CREDITS.md", "CREDITS.md"],
  ["THIRD_PARTY_NOTICES.md", "THIRD_PARTY_NOTICES.md"],
  ["ICON_ATTRIBUTIONS.md", "ICON_ATTRIBUTIONS.md"],
  ["LICENSES/cssgg-MIT.txt", "LICENSES/cssgg-MIT.txt"],
  ["LICENSES/remix-Apache-2.0.txt", "LICENSES/remix-Apache-2.0.txt"],
  ["LICENSES/carbon-Apache-2.0.txt", "LICENSES/carbon-Apache-2.0.txt"],
  ["LICENSES/fontawesome.txt", "LICENSES/fontawesome.txt"],
  ["LICENSES/CC-BY-4.0.txt", "LICENSES/CC-BY-4.0.txt"],
  ["LICENSES/SVG-Repo.txt", "LICENSES/SVG-Repo.txt"],
  ["LICENSES/jost-OFL-1.1.txt", "LICENSES/jost-OFL-1.1.txt"],
  ["LICENSES/rubik-OFL-1.1.txt", "LICENSES/rubik-OFL-1.1.txt"],
  ["LICENSES/tektur-OFL-1.1.txt", "LICENSES/tektur-OFL-1.1.txt"],
  ["LICENSES/dnd5e-MIT.txt", "LICENSES/dnd5e-MIT.txt"],
  [
    "LICENSES/diwako-cpred-additions-MIT.txt",
    "LICENSES/diwako-cpred-additions-MIT.txt",
  ],
  ["LICENSES/codepen-glitch-MIT.txt", "LICENSES/codepen-glitch-MIT.txt"],
  ["LICENSES/CC-BY-3.0.txt", "LICENSES/CC-BY-3.0.txt"],
  ["LICENSES/CC-BY-SA-4.0.txt", "LICENSES/CC-BY-SA-4.0.txt"],
  ["src/tiles/netarch/Credits.txt", "tiles/netarch/Credits.txt"],
];

export function copyLegalNotices(root, destination) {
  // Read everything first so a missing notice fails the build before copying.
  const files = LEGAL_NOTICE_FILES.map(([source, installed]) => [
    installed,
    fs.readFileSync(path.join(root, source)),
  ]);
  for (const [installed, contents] of files) {
    const target = path.join(destination, installed);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  }
}
