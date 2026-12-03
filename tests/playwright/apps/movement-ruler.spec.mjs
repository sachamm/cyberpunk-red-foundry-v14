import { test, expect } from "@playwright/test";
import { installConsoleErrorHarness } from "../../../tools/playwright/session/console-harness.mjs";
import { reloadReadyWorld } from "../../../tools/playwright/session/world.mjs";
import { createCharacterViaUI } from "../actors/character-sheet-helpers.mjs";
import {
  closeDocSheet,
  uniqueName,
  createCanvasTokenViaUI,
  openCanvasTokenHudViaUI,
  openSidebarTab,
} from "../../../tools/playwright/ui/index.mjs";

installConsoleErrorHarness();
test.use({ actionTimeout: 15000 });

for (const moveScore of [3, 7, 10]) {
  test(`MOVE ${moveScore} colours each movement square across the walk and run boundaries`, async ({
    page,
  }) => {
    test.setTimeout(180000);
    const { actorId, sheetId } = await createCharacterViaUI(page);
    const move = page.locator(
      `#${sheetId} input[name="system.stats.move.value"]`,
    );
    await move.fill(String(moveScore));
    await move.press("Tab");
    await page.waitForFunction(
      ({ id, score }) =>
        game.actors.get(id).system.derivedStats.walk.value === score * 2,
      { id: actorId, score: moveScore },
    );
    await closeDocSheet(page, { collection: "actors", id: actorId });
    const name = uniqueName("movement-bands");
    const tokenId = await createCanvasTokenViaUI(page, { actorId, name });

    await openSidebarTab(page, "scenes");
    await page
      .locator("#scenes .directory-item")
      .filter({ hasText: name })
      .click({ button: "right" });
    await page
      .locator("#context-menu .context-item")
      .filter({ hasText: /^Edit$/ })
      .click();
    const config = page.locator(".scene-config");
    await config.locator('[data-tab="grid"]').first().click();
    await config.locator('input[name="grid.size"]').fill("50");
    await config.locator('input[name="grid.distance"]').fill("2");
    await config.locator('input[name="grid.units"]').fill("m");
    await config.locator('button[type="submit"]').click();
    await page.locator('.application.dialog [data-action="yes"]').click();
    await expect(config).toHaveCount(0);
    await reloadReadyWorld(page);
    await page.waitForFunction(() => canvas.ready);
    expect(
      await page.evaluate(
        () => game.modules.filter((module) => module.active).length,
      ),
    ).toBe(0);

    await openCanvasTokenHudViaUI(page, tokenId);
    await page.locator('#token-hud [data-action="combat"]').click();
    await page.keyboard.press("Escape");
    await openSidebarTab(page, "combat");
    await page.locator('#combat [data-action="startCombat"]').click();
    await page.waitForFunction(() => game.combat?.started);

    try {
      for (const [distance, green, yellow, red] of [
        [moveScore * 2, moveScore, 0, 0],
        [moveScore * 2 + 2, moveScore, 1, 0],
        [moveScore * 4, moveScore, moveScore, 0],
        [moveScore * 4 + 2, moveScore, moveScore, 1],
        [moveScore * 4 + 4, moveScore, moveScore, 2],
      ]) {
        await test.step(`${distance} metres`, async () => {
          const points = await page.evaluate(
            ({ tokenId: id, distance: d }) => {
              const token = canvas.tokens.get(id);
              return {
                start: canvas.clientCoordinatesFromCanvas(token.center),
                end: canvas.clientCoordinatesFromCanvas({
                  x:
                    token.center.x +
                    (d / canvas.grid.distance) * canvas.grid.size,
                  y: token.center.y,
                }),
              };
            },
            { tokenId, distance },
          );
          if (distance === moveScore * 2) {
            await page.mouse.move(points.start.x, points.start.y);
            await page.waitForFunction(
              (id) => canvas.tokens.get(id).hover,
              tokenId,
            );
            // Hold the selection click beyond Foundry's double-click window,
            // otherwise the following press opens the character sheet.
            await page.mouse.click(points.start.x, points.start.y, {
              delay: 300,
            });
            await page.waitForFunction(
              (id) => canvas.tokens.get(id).controlled,
              tokenId,
            );
            await page.mouse.down();
            await page.waitForFunction((id) => {
              const mouse = canvas.tokens.get(id).mouseInteractionManager;
              return mouse.state === mouse.states.GRABBED;
            }, tokenId);
            // Start the drag inside the token's hit area before moving away.
            // Otherwise a throttled first move can leave the hit area while
            // still GRABBED, which makes Foundry cancel the interaction.
            await expect
              .poll(async () => {
                const state = await page.evaluate((id) => {
                  const mouse = canvas.tokens.get(id).mouseInteractionManager;
                  return {
                    state: mouse.state,
                    grabbed: mouse.states.GRABBED,
                    dragging: mouse.states.DRAG,
                  };
                }, tokenId);
                if (state.state === state.dragging) return true;
                if (state.state !== state.grabbed) {
                  await page.mouse.up();
                  await page.mouse.move(points.start.x, points.start.y);
                  await page.mouse.click(points.start.x, points.start.y, {
                    delay: 300,
                  });
                  await page.mouse.down();
                }
                await page.mouse.move(points.start.x + 11, points.start.y);
                await page.mouse.move(points.start.x + 12, points.start.y);
                return page.evaluate((id) => {
                  const mouse = canvas.tokens.get(id).mouseInteractionManager;
                  return mouse.state === mouse.states.DRAG;
                }, tokenId);
              })
              .toBe(true);
          }
          await page.mouse.move(points.end.x, points.end.y, { steps: 8 });
          await expect
            .poll(async () => {
              // Foundry throttles pointer moves to the canvas frame rate (10 FPS
              // in this fixture). Repeat the final move until it is consumed.
              await page.mouse.move(points.end.x - 1, points.end.y);
              await page.mouse.move(points.end.x, points.end.y);
              return page.evaluate((id) => {
                const layer = canvas.interface.grid.getHighlightLayer(
                  `TokenRuler.${id}`,
                );
                if (!layer) return [];
                // Read the polygons actually drawn by Foundry, excluding the origin square.
                const origin = canvas.grid.getOffset(
                  canvas.tokens.get(id).center,
                );
                const center = canvas.grid.getCenterPoint(origin);
                const colors = layer.geometry.graphicsData
                  .filter((data) => !data.shape.contains(center.x, center.y))
                  .map((data) => data.fillStyle.color);
                return [0x00ff00, 0xffff00, 0xff0000].map(
                  (color) => colors.filter((c) => c === color).length,
                );
              }, tokenId);
            })
            .toEqual([green, yellow, red]);
          if (distance === moveScore * 4 + 4)
            await page.screenshot({
              path: `.playwright/movement-bands-${moveScore}.png`,
            });
        });
      }
    } finally {
      await page.keyboard.press("Escape");
      await page.mouse.up();
      await openSidebarTab(page, "combat");
      await page.locator('#combat [data-action="endCombat"]').click();
      await page.locator('.application.dialog [data-action="yes"]').click();
      await page.waitForFunction(() => !game.combat?.started);
    }
  });
}
