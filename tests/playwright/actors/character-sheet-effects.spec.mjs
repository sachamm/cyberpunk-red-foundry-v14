import { test, expect } from "@playwright/test";
import { installConsoleErrorHarness } from "../../../tools/playwright/session/console-harness.mjs";
import {
  addModViaUI,
  closeActiveEffectConfigViaUI,
  closeAndReopenActorSheet,
  closeDocSheet,
  createEffectViaUI,
  uniqueName,
} from "../../../tools/playwright/ui/index.mjs";
import {
  CHARACTER_FIELD,
  createCharacterViaUI,
  statValueInput,
} from "./character-sheet-helpers.mjs";

/*
 * Character sheet stats under active effects: the stat inputs are bound to the
 * effect-modified value, and AppV2 form submission resubmits every field.
 * Without a guard, any sheet update persists the modified value as the new
 * base and the effect re-stacks on top of it (#1473). All stats default to 6.
 */

installConsoleErrorHarness();

const statBase = (page, actorId, stat) =>
  page.evaluate(
    ({ id, stat }) => game.actors.get(id)._source.system.stats[stat].value,
    { id: actorId, stat },
  );

test.describe("Character sheet — stat effects", () => {
  test("a +2 BODY effect does not re-stack onto the base on any sheet update", async ({
    page,
  }) => {
    const { actorId, sheetId } = await createCharacterViaUI(page);
    const sheet = page.locator(`#${sheetId}`);

    let aeConfig;
    let effectId;
    await test.step("a fresh character has BODY base 6", async () => {
      expect(await statBase(page, actorId, "body")).toBe(6);
      await expect(sheet.locator(statValueInput("body"))).toHaveValue("6");
    });

    await test.step("a +2 BODY stat effect is created through the effects tab", async () => {
      await sheet.locator('.navtabs-right [data-tab="effects"]').click();
      ({ aeConfig, effectId } = await createEffectViaUI(page, sheet, {
        ownerType: "actor",
        ownerId: actorId,
      }));

      await aeConfig.locator('nav [data-tab="changes"]').click();
      const row = await addModViaUI(aeConfig);
      await row.locator(".key-cat").selectOption("stat");

      const statRow = aeConfig.locator(".changes-list > li").nth(0);
      await expect(
        statRow.locator('.key-key option[value="system.stats.body.value"]'),
      ).toHaveCount(1);
      await statRow.locator(".key-key").selectOption("system.stats.body.value");
      await statRow.locator(".change-value input").fill("2");
      await statRow.locator(".change-value input").dispatchEvent("change");

      await page.waitForFunction(
        ({ aid, eid }) => {
          const effect = game.actors.get(aid)?.effects?.get(eid);
          const change = effect?.system?.changes?.[0];
          return (
            change?.key === "system.stats.body.value" &&
            Number(change?.value) === 2 &&
            change?.type === "add" &&
            effect?.getFlag(game.system.id, "changes.cats.0") === "stat"
          );
        },
        { aid: actorId, eid: effectId },
      );
      await closeActiveEffectConfigViaUI(page, aeConfig);
    });

    await test.step("the sheet shows the modified 8 while the base stays 6", async () => {
      expect(await statBase(page, actorId, "body")).toBe(6);
      await expect(sheet.locator(statValueInput("body"))).toHaveValue("8");
    });

    await test.step("renaming the actor does not bake the modified value into the base", async () => {
      const name = uniqueName("character");
      await sheet.locator(CHARACTER_FIELD.nameInput).fill(name);
      await sheet.locator(CHARACTER_FIELD.nameInput).press("Tab");
      await page.waitForFunction(
        ({ id, name }) => game.actors.get(id)?.name === name,
        { id: actorId, name },
      );
      expect(await statBase(page, actorId, "body")).toBe(6);
      await expect(sheet.locator(statValueInput("body"))).toHaveValue("8");
    });

    await test.step("editing an unaffected stat still persists", async () => {
      await sheet.locator(statValueInput("int")).fill("7");
      await sheet.locator(statValueInput("int")).press("Tab");
      await page.waitForFunction(
        (id) => game.actors.get(id)._source.system.stats.int.value === 7,
        actorId,
      );
      expect(await statBase(page, actorId, "body")).toBe(6);
      await expect(sheet.locator(statValueInput("int"))).toHaveValue("7");
      await expect(sheet.locator(statValueInput("body"))).toHaveValue("8");
    });

    await test.step("base 6 and modified 8 persist on a fresh render", async () => {
      const freshSheet = await closeAndReopenActorSheet(page, actorId);
      expect(await statBase(page, actorId, "body")).toBe(6);
      await expect(
        page.locator(`#${freshSheet} ${statValueInput("body")}`),
      ).toHaveValue("8");
    });

    await closeDocSheet(page, { collection: "actors", id: actorId });
  });
});
