import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { gotoReadyWorld } from "../../../tools/playwright/session/world.mjs";
import {
  createItemViaUI,
  expectSheetRendered,
  openItemSettings,
  uniqueName,
} from "../../../tools/playwright/ui/index.mjs";

test.beforeEach(async ({ page }) => gotoReadyWorld(page));

test("replacement images and animations decode from the installed system", async ({
  page,
}) => {
  test.setTimeout(180000);
  const imagePaths = [
    ...fs
      .readdirSync("src/tiles/netarch/WebP")
      .map((name) => `tiles/netarch/WebP/${name}`),
    "images/Foundry-Background.webp",
    "images/Repo-Header.webp",
    "images/compendium-banner.webp",
    "maps/S0L-DCJunction-NOGRID1080.jpg",
    "maps/S0L-DCStreets-NOGRID1080.jpg",
    "tiles/netarch/S0L-BlankNetMap-4k.jpg",
    "assets/scenes/Dystopian_City_Junction_thumb.webp",
    "assets/scenes/Dystopian_City_Streets_thumb.webp",
    "assets/scenes/Netarch_Template_thumb.webp",
    "icons/compendium/cyberware/artificial_shoulder_mount.svg",
    "icons/compendium/cyberware/implanted_linearframe_beta.svg",
    "icons/compendium/cyberware/implanted_linearframe_sigma.svg",
    "icons/compendium/cyberware/neural_link.svg",
    "icons/compendium/cyberware/radiation_detector.svg",
    "icons/compendium/cyberware/shift_tacts.svg",
    "icons/compendium/default/default-implanted-linearframe.svg",
    "icons/compendium/default/default-linearframe.svg",
    "icons/compendium/drugs/blue_glass.svg",
    "icons/compendium/gear/audio_recorder.svg",
    "icons/compendium/status/radiation_high.svg",
    "icons/compendium/upgrades/armored_chassis.svg",
    "icons/compendium/upgrades/smuggling_upgrade.svg",
  ];
  const videoPaths = [
    ...fs
      .readdirSync("src/tiles/netarch/WebM")
      .map((name) => `tiles/netarch/WebM/${name}`),
    "tiles/netarch/S0L-BlankNetMap-VTT.webm",
  ];
  const results = await page.evaluate(
    async ({ images, videos }) => {
      const decoded = [];
      for (const asset of images) {
        const image = new Image();
        image.src = `systems/cyberpunk-red-core/${asset}`;
        await image.decode();
        decoded.push({
          asset,
          width: image.naturalWidth,
          height: image.naturalHeight,
        });
      }
      for (const asset of videos) {
        const video = document.createElement("video");
        video.muted = true;
        video.src = `systems/cyberpunk-red-core/${asset}`;
        await new Promise((resolve, reject) => {
          const timer = setTimeout(
            () => reject(new Error(`Video decode timed out: ${asset}`)),
            10000,
          );
          video.onloadeddata = () => {
            clearTimeout(timer);
            resolve();
          };
          video.onerror = () => {
            clearTimeout(timer);
            reject(new Error(`Video decode failed: ${asset}`));
          };
          video.load();
        });
        await video.play();
        decoded.push({
          asset,
          width: video.videoWidth,
          height: video.videoHeight,
          duration: video.duration,
        });
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
      return decoded;
    },
    { images: imagePaths, videos: videoPaths },
  );
  expect(results).toHaveLength(imagePaths.length + videoPaths.length);
  for (const asset of results) {
    expect(asset.width, asset.asset).toBeGreaterThan(0);
    expect(asset.height, asset.asset).toBeGreaterThan(0);
    if (asset.duration !== undefined) {
      expect(Number.isFinite(asset.duration), asset.asset).toBe(true);
      expect(asset.duration, asset.asset).toBeGreaterThan(0);
    }
  }
});

for (const animated of [false, true]) {
  test(`NET scene generation keeps ${animated ? "animated" : "static"} replacement media and DV variants`, async ({
    page,
  }) => {
    const name = uniqueName(`release-net-${animated ? "animated" : "static"}`);
    const id = await createItemViaUI(page, { type: "netarch", name });
    const sheetId = await expectSheetRendered(page, {
      collection: "items",
      id,
    });
    const sheet = await openItemSettings(page, sheetId);
    await sheet
      .locator('.netarch-level-action[data-action-type="create"]')
      .click();
    const floor = page
      .locator(".application.dialog")
      .filter({ has: page.locator('select[name="floor"]') });
    await floor.locator('select[name="floor"]').selectOption("1");
    await floor
      .locator('select[name="content"]')
      .selectOption("CPR.netArchitecture.floor.options.password");
    await floor.locator('select[name="dv"]').selectOption("8");
    await floor.locator('[data-action="confirm"]').click();
    await expect(floor).toHaveCount(0);
    await sheet.locator(".netarch-generate-custom").click();
    const dialog = page
      .locator(".application.dialog")
      .filter({ has: page.locator('input[name="animated"]') });
    await dialog.locator('input[name="animated"]').setChecked(animated);
    await dialog.locator('[data-action="confirm"]').click();
    const sceneName = `${name}${animated ? " (animated)" : ""}`;
    await page.waitForFunction(
      (expected) => game.scenes.getName(expected)?.tiles.size > 0,
      sceneName,
    );
    const scene = await page.evaluate((expected) => {
      const value = game.scenes.getName(expected);
      return {
        background: value.background.src,
        tiles: value.tiles.map((tile) => tile.texture.src),
      };
    }, sceneName);
    expect(scene.background).toContain(
      animated ? "S0L-BlankNetMap-VTT.webm" : "S0L-BlankNetMap-4k.jpg",
    );
    expect(
      scene.tiles.some((src) =>
        src.endsWith(`PasswordDV8.${animated ? "webm" : "webp"}`),
      ),
    ).toBe(true);
  });
}
