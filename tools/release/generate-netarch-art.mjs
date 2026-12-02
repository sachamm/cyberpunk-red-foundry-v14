// Original geometric scene and NET artwork for the v14 fork (GPL-3.0-only).
// No previous media are read. Run from the repository root with an optional output directory.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const output = path.resolve(
  process.argv[2] ?? ".playwright/netarch-art-preview",
);
fs.mkdirSync(output, { recursive: true });
const names = [
  "Arrow",
  "Asp",
  "Balron",
  "BlackIce",
  "ControlNode",
  "ControlNodeDV10",
  "ControlNodeDV12",
  "ControlNodeDV6",
  "ControlNodeDV8",
  "Demon",
  "Dragon",
  "Efreet",
  "File",
  "FileDV10",
  "FileDV12",
  "FileDV6",
  "FileDV8",
  "Giant",
  "Hellhound",
  "Imp",
  "Killer",
  "Kraken",
  "Liche",
  "Password",
  "PasswordDV10",
  "PasswordDV12",
  "PasswordDV6",
  "PasswordDV8",
  "Raven",
  "Root",
  "Sabertooth",
  "Scorpion",
  "Skunk",
  "Wisp",
];
const svg = (width, height, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><desc>Original geometric fork artwork, 2026-12-02. GPL-3.0-only. No source artwork incorporated.</desc>${body}</svg>`;

function tile(name) {
  if (name === "Arrow") {
    return svg(
      512,
      512,
      '<path d="M28 256h440m-120-100 120 100-120 100" fill="none" stroke="#8adfd5" stroke-width="32" stroke-linecap="round" stroke-linejoin="round"/>',
    );
  }
  const [kind, dv] = name.split("DV");
  let symbol;
  if (kind === "Password") {
    symbol =
      '<rect x="170" y="210" width="172" height="132" rx="20"/><path d="M197 210v-60a59 59 0 0 1 118 0v60"/><circle cx="256" cy="270" r="14"/><path d="M256 284v24"/>';
  } else if (kind === "File") {
    symbol =
      '<path d="M177 102h105l53 55v188H177zM282 102v55h53M212 218h87m-87 40h87m-87 40h55"/>';
  } else if (kind === "ControlNode") {
    symbol =
      '<rect x="181" y="151" width="150" height="150" rx="16"/><path d="M211 101v50m45-50v50m45-50v50m-90 150v50m45-50v50m45-50v50M131 181h50m-50 45h50m-50 45h50m150-90h50m-50 45h50m-50 45h50"/><circle cx="256" cy="226" r="30"/>';
  } else if (kind === "Root") {
    symbol =
      '<circle cx="256" cy="207" r="87"/><path d="M256 125v163m-64-95 64-68 64 68"/>';
  } else {
    symbol =
      '<path d="m256 103 114 65v129l-114 65-114-65V168zM202 205l28 25m80-25-28 25M218 284h76"/>';
  }
  return svg(
    512,
    512,
    `<rect x="16" y="16" width="480" height="480" rx="62" fill="#0c1c2b" stroke="#365c72" stroke-width="8"/><g fill="none" stroke="#8adfd5" stroke-width="16" stroke-linejoin="round" stroke-linecap="round">${symbol}</g><text x="256" y="416" text-anchor="middle" font-family="monospace" font-size="${kind.length > 10 ? 30 : 37}" fill="#e2f5f3">${kind.replace(/([a-z])([A-Z])/g, "$1 $2").toUpperCase()}</text>${dv ? `<text x="256" y="463" text-anchor="middle" font-family="monospace" font-size="29" fill="#ef9aae">DV ${dv}</text>` : ""}`,
  );
}

function streetMap(junction) {
  let buildings = "";
  for (let y = 58; y < 1000; y += 242) {
    for (let x = 55; x < 1840; x += 300) {
      const centerX = x + 125;
      const centerY = y + 90;
      const roadX = junction
        ? centerX > 810 && centerX < 1110
        : centerX > 550 && centerX < 850;
      if (roadX || (junction && centerY > 415 && centerY < 660)) continue;
      buildings += `<g><rect x="${x}" y="${y}" width="245" height="177" rx="8" fill="#738b96" stroke="#a7bdc4" stroke-width="8"/><rect x="${x + 18}" y="${y + 18}" width="209" height="141" fill="#455d6b"/><rect x="${x + 32}" y="${y + 36}" width="72" height="40" fill="#263c4c" stroke="#8ba8b3" stroke-width="4"/><path d="M${x + 139} ${y + 36}v90m20-90v90m20-90v90" stroke="#6a858f" stroke-width="9"/></g>`;
    }
  }
  const road = junction
    ? '<path d="M960 0v1080M0 540h1920" stroke="#171f2b" stroke-width="190"/><path d="M960 0v1080M0 540h1920" stroke="#d4be70" stroke-width="5" stroke-dasharray="28 24"/>'
    : '<path d="M700 0v1080" stroke="#171f2b" stroke-width="190"/><path d="M700 0v1080" stroke="#d4be70" stroke-width="5" stroke-dasharray="28 24"/>';
  return svg(
    1920,
    1080,
    `<rect width="1920" height="1080" fill="#314654"/>${road}${buildings}<text x="1570" y="1050" font-family="monospace" font-size="20" fill="#b8d0d6">${junction ? "JUNCTION" : "SERVICE STREET"} / 01</text>`,
  );
}

const blank = svg(
  3840,
  2160,
  '<defs><pattern id="netgrid" width="110" height="110" patternUnits="userSpaceOnUse"><path d="M110 0H0v110" fill="none" stroke="#376477" stroke-width="2"/><circle cx="0" cy="0" r="5" fill="#73b8be"/></pattern></defs><rect width="100%" height="100%" fill="#081724"/><rect width="100%" height="100%" fill="url(#netgrid)"/>',
);
const stills = {
  "S0L-DCJunction-NOGRID1080": streetMap(true),
  "S0L-DCStreets-NOGRID1080": streetMap(false),
  "S0L-BlankNetMap-4k": blank,
};
const browser = await chromium.launch({ args: ["--no-sandbox"] });
try {
  const page = await browser.newPage();
  async function render(source, type, scale = 1) {
    return page.evaluate(
      async ({ source: text, type: mime, scale: ratio }) => {
        const image = new Image();
        image.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(text)))}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth * ratio;
        canvas.height = image.naturalHeight * ratio;
        canvas
          .getContext("2d")
          .drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL(mime, 0.94).split(",")[1];
      },
      { source, type, scale },
    );
  }
  async function animate(source) {
    return page.evaluate(async (text) => {
      const image = new Image();
      image.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(text)))}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      const stream = canvas.captureStream(8);
      const chunks = [];
      const recorder = new MediaRecorder(stream, {
        mimeType: "video/webm;codecs=vp9",
        videoBitsPerSecond: 600000,
      });
      recorder.ondataavailable = (event) => chunks.push(event.data);
      const stopped = new Promise((resolve) => {
        recorder.onstop = resolve;
      });
      recorder.start();
      for (let frame = 0; frame < 10; frame += 1) {
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0);
        context.fillStyle = `rgba(112,220,210,${0.02 + 0.025 * (1 + Math.sin((frame * Math.PI) / 5))})`;
        context.fillRect(0, 0, canvas.width, canvas.height);
        await new Promise((resolve) => setTimeout(resolve, 125));
      }
      recorder.stop();
      await stopped;
      stream.getTracks().forEach((track) => track.stop());
      const bytes = new Uint8Array(
        await new Blob(chunks, { type: "video/webm" }).arrayBuffer(),
      );
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    }, source);
  }
  for (const name of names) {
    const source = tile(name);
    fs.writeFileSync(path.join(output, `${name}.svg`), source);
    fs.writeFileSync(
      path.join(output, `${name}.webp`),
      Buffer.from(await render(source, "image/webp"), "base64"),
    );
    fs.writeFileSync(
      path.join(output, `${name}.webm`),
      Buffer.from(await animate(source), "base64"),
    );
    console.log(`Rendered original NET tile: ${name}`);
  }
  for (const [name, source] of Object.entries(stills)) {
    fs.writeFileSync(path.join(output, `${name}.svg`), source);
    fs.writeFileSync(
      path.join(output, `${name}.jpg`),
      Buffer.from(await render(source, "image/jpeg"), "base64"),
    );
  }
  fs.writeFileSync(
    path.join(output, "S0L-BlankNetMap-VTT.webm"),
    Buffer.from(await animate(blank), "base64"),
  );
  const thumbnails = {
    Dystopian_City_Junction_thumb: stills["S0L-DCJunction-NOGRID1080"],
    Dystopian_City_Streets_thumb: stills["S0L-DCStreets-NOGRID1080"],
    Netarch_Template_thumb: blank,
  };
  for (const [name, source] of Object.entries(thumbnails)) {
    const ratio = name === "Netarch_Template_thumb" ? 0.125 : 0.25;
    fs.writeFileSync(
      path.join(output, `${name}.webp`),
      Buffer.from(await render(source, "image/webp", ratio), "base64"),
    );
  }
  await page.setViewportSize({ width: 1400, height: 1000 });
  const img = (name, width) =>
    `<img width="${width}" src="data:image/svg+xml;base64,${Buffer.from(fs.readFileSync(path.join(output, `${name}.svg`))).toString("base64")}">`;
  await page.setContent(
    `<body style="background:#07111b;color:#e2f5f3;font:24px sans-serif;padding:24px"><h1>Original sample scenes and NET tiles</h1>${img("S0L-DCJunction-NOGRID1080", 650)} ${img("S0L-DCStreets-NOGRID1080", 650)}<div>${["Root", "PasswordDV8", "FileDV10", "ControlNodeDV12", "Hellhound", "Arrow"].map((name) => img(name, 205)).join(" ")}</div></body>`,
  );
  await page.screenshot({
    path: path.join(output, "preview.png"),
    fullPage: true,
  });
  console.log(
    `Prepared original maps and ${names.length} static/animated NET tiles in ${output}`,
  );
} finally {
  await browser.close();
}
