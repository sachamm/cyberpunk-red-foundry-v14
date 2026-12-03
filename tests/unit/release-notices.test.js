import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { copyLegalNotices } from "../../tools/release/notices.mjs";

const temporaryRoots = [];
const root = process.cwd();
const required = [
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

function temporaryRoot() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "cpr-notices-"));
  temporaryRoots.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of temporaryRoots.splice(0))
    fs.rmSync(directory, { recursive: true, force: true });
});

describe("distribution notices", () => {
  it("ships verbatim licenses and tile credits at installed paths", () => {
    const destination = temporaryRoot();
    copyLegalNotices(root, destination);
    for (const [source, installed] of required) {
      expect(fs.readFileSync(path.join(destination, installed))).toEqual(
        fs.readFileSync(path.join(root, source)),
      );
    }
  });

  it("fails before writing output if a required font license is missing", () => {
    const fixture = temporaryRoot();
    for (const [source] of required) {
      if (source === "LICENSES/tektur-OFL-1.1.txt") continue;
      const target = path.join(fixture, source);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(path.join(root, source), target);
    }
    const destination = path.join(fixture, "output");
    expect(() => copyLegalNotices(fixture, destination)).toThrow(/tektur/);
    expect(fs.existsSync(destination)).toBe(false);
  });
});
