// Original geometric fork artwork. Run with Node 24 from the repository root.
// Optional first argument selects the preview output directory. No source artwork is read.

import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
const output = path.resolve(process.argv[2] ?? ".playwright/artwork-preview");
fs.mkdirSync(output, { recursive: true });
const wrap = (name, body) =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><title>' +
  name +
  '</title><desc>Original geometric artwork prepared for the Foundry v14 fork, 2 December 2026. GPL-3.0-only. No source artwork incorporated.</desc><rect x="20" y="20" width="472" height="472" rx="76" fill="#101c29"/><g stroke="#96d9d0" stroke-width="19" stroke-linejoin="round" stroke-linecap="round" fill="none">' +
  body +
  "</g></svg>";
const robot =
  '<path d="M174 132h164v176H174zM154 168h-50v140h50m204-140h50v140h-50M198 334v76m116-76v76M220 92h72"/><circle cx="220" cy="226" r="15" fill="#e66d83"/><circle cx="292" cy="226" r="15" fill="#e66d83"/>';
const radiation =
  '<circle cx="256" cy="266" r="30" fill="#e66d83" stroke="none"/>' +
  [0, 120, 240]
    .map(
      (a) =>
        '<path transform="rotate(' +
        a +
        ' 256 266)" d="M231 219l-52-92q77-44 154 0l-52 92" fill="#96d9d0" stroke="none"/>',
    )
    .join("");
const shapes = {
  "artificial_shoulder_mount.svg":
    '<circle cx="256" cy="244" r="67"/><circle cx="256" cy="244" r="20" fill="#e66d83"/><path d="M256 90v64m-145 0 52 43m238-43-52 43M153 312l-48 63m254-63 48 63M208 314l-22 95m118-95 22 95"/>',
  "implanted_linearframe_beta.svg": robot,
  "implanted_linearframe_sigma.svg":
    robot + '<path stroke="#e66d83" d="M192 286h128"/>',
  "default-implanted-linearframe.svg": robot + '<path d="M256 150v42"/>',
  "default-linearframe.svg": robot,
  "neural_link.svg":
    '<path d="M174 370v-62c-52-36-51-150 9-181 30-37 109-37 140 0 49 24 58 83 44 119l-15 26h-36v98"/><path d="M222 147v82h-37m107-82v82h36m-73-103v171"/><circle cx="255" cy="329" r="19" fill="#e66d83"/><path d="M210 399h91"/>',
  "radiation_detector.svg":
    '<rect x="106" y="85" width="300" height="340" rx="35"/>' +
    radiation +
    '<path d="M158 385h196"/>',
  "shift_tacts.svg":
    '<path d="M79 256q177-211 354 0-177 211-354 0z"/><circle cx="256" cy="256" r="80"/><circle cx="256" cy="256" r="30" fill="#e66d83"/><path d="M256 177v39m0 80v39m-79-79h39m80 0h39"/>',
  "blue_glass.svg":
    '<path d="M214 92h84m-64 0v91l-87 172q-23 52 32 52h154q55 0 32-52l-87-172V92"/><path d="M177 326h158"/><path d="m256 226 23 36-23 36-23-36z" fill="#e66d83"/><circle cx="222" cy="369" r="9"/><circle cx="288" cy="353" r="9"/>',
  "audio_recorder.svg":
    '<rect x="132" y="75" width="248" height="360" rx="39"/><rect x="172" y="117" width="168" height="99" rx="12"/><circle cx="256" cy="294" r="40" fill="#e66d83"/><path d="M183 385h25m42 0h25m42 0h15"/>',
  "radiation_high.svg":
    '<path d="m256 79 168 305H88z"/><g transform="translate(90 100) scale(.65)">' +
    radiation +
    "</g>",
  "armored_chassis.svg":
    '<path d="M89 328v-80l49-100h201l50 100v60M90 248h277M139 328v44m187-11v22"/><circle cx="155" cy="288" r="10"/><path d="m344 248 81 33v62q-6 54-81 94-75-40-81-94v-62z" fill="#101c29"/><path d="m310 338 23 24 48-51" stroke="#e66d83"/>',
  "smuggling_upgrade.svg":
    '<path d="m109 166 147-66 147 66v183l-147 67-147-67zM109 166l147 70 147-70M256 236v180M176 137l147 69"/><rect x="272" y="279" width="90" height="81" rx="12" fill="#101c29"/><path d="M301 319h32" stroke="#e66d83"/>',
};
for (const [file, body] of Object.entries(shapes))
  fs.writeFileSync(
    path.join(output, file),
    wrap(file.replace(".svg", "").replaceAll("_", " "), body),
  );
const background = (width, height, title, subtitle) =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="' +
  width +
  '" height="' +
  height +
  '" viewBox="0 0 ' +
  width +
  " " +
  height +
  '"><desc>Original geometric fork artwork; GPL-3.0-only; 2026-12-02.</desc><defs><linearGradient id="field" x2="1" y2="1"><stop stop-color="#08121e"/><stop offset="1" stop-color="#1d3c50"/></linearGradient><pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M64 0H0v64" fill="none" stroke="#58a7bb" stroke-opacity=".12"/></pattern></defs><rect width="100%" height="100%" fill="url(#field)"/><rect width="100%" height="100%" fill="url(#grid)"/><g fill="none" stroke="#6cd4ca" stroke-opacity=".35" stroke-width="2"><path d="M0 ' +
  height * 0.78 +
  "H" +
  width * 0.63 +
  "l" +
  width * 0.18 +
  "-" +
  height * 0.43 +
  "H" +
  width +
  '"/><path d="M' +
  width * 0.7 +
  " 0v" +
  height * 0.31 +
  "l" +
  width * 0.18 +
  " " +
  height * 0.32 +
  "V" +
  height +
  '"/></g><rect x="' +
  width * 0.06 +
  '" y="' +
  height * 0.28 +
  '" width="8" height="' +
  height * 0.38 +
  '" fill="#8adfd5"/><text x="' +
  width * 0.09 +
  '" y="' +
  height * 0.49 +
  '" font-family="sans-serif" font-size="' +
  height * 0.115 +
  '" letter-spacing="4" fill="#e2f5f3">' +
  title +
  '</text><text x="' +
  width * 0.09 +
  '" y="' +
  height * 0.64 +
  '" font-family="sans-serif" font-size="' +
  height * 0.052 +
  '" fill="#9bc1cf">' +
  subtitle +
  "</text></svg>";
const media = {
  "Foundry-Background": background(
    1920,
    1080,
    "CORE SYSTEM",
    "for use with Cyberpunk RED · Foundry v14",
  ),
  "Repo-Header": background(
    1600,
    600,
    "CORE SYSTEM",
    "for use with Cyberpunk RED · Independent Foundry v14 fork",
  ),
  "compendium-banner": background(
    960,
    240,
    "CORE COMPENDIA",
    "for use with Cyberpunk RED",
  ),
};
for (const [name, svg] of Object.entries(media))
  fs.writeFileSync(output + "/" + name + ".svg", svg);
const browser = await chromium.launch({ args: ["--no-sandbox"] });
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 1550 },
  });
  for (const name of Object.keys(media)) {
    const data = await page.evaluate(async (svg) => {
      const img = new Image();
      img.src =
        "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svg)));
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      return c.toDataURL("image/webp", 0.94).split(",")[1];
    }, media[name]);
    fs.writeFileSync(
      output + "/" + name + ".webp",
      Buffer.from(data, "base64"),
    );
  }
  const image = (name, style) =>
    '<img style="' +
    style +
    '" src="data:image/svg+xml;base64,' +
    Buffer.from(fs.readFileSync(output + "/" + name)).toString("base64") +
    '">';
  await page.setContent(
    '<body style="margin:0;background:#07111b;padding:32px;color:#dff7f0;font:20px sans-serif"><h1>Proposed original fork artwork</h1>' +
      image("Repo-Header.svg", "width:1130px;height:auto;border-radius:16px") +
      '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:24px;margin-top:32px">' +
      Object.keys(shapes)
        .map(
          (x) =>
            "<div>" +
            image(x, "width:230px;height:230px") +
            '<p style="font-size:14px">' +
            x +
            "</p></div>",
        )
        .join("") +
      "</div></body>",
  );
  await page.screenshot({ path: output + "/preview.png", fullPage: true });
  console.log("Prepared 13 original icons and 3 logo-free images: " + output);
} finally {
  await browser.close();
}
