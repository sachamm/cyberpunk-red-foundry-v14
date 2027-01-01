import { test, expect } from "@playwright/test";
import {
  gotoReadyWorld,
  openPlayerPage,
} from "../../../tools/playwright/session/world.mjs";
import {
  activateGearTab,
  closeAndReopenActorSheet,
  closeDocSheet,
  closeOwnedItemSheet,
  createDocumentViaUI,
  createLoadableWeapon,
  dragItemToActorSheet,
  dragOwnedItemToActorSheet,
  equipWeapon,
  expectSheetRendered,
  openItemSettings,
  openOwnedItemSheet,
  ownedItemIdByName,
  placeSheetsSideBySide,
  positionActorSheet,
  reopenActorSheetViaUI,
  resolveYesNo,
  setItemField,
  sheet,
  uniqueName,
  yesNoDialog,
} from "../../../tools/playwright/ui/index.mjs";
import {
  FIELD,
  purchaseAllViaUI,
  setContainerTypeViaUI,
  setTradePartnerWithWealth,
} from "./container-sheet-helpers.mjs";

async function dragWorldItemAndGetId(page, { actorId, actorSheetId, itemId }) {
  const before = await page.evaluate(
    (id) => game.actors.get(id).items.map((item) => item.id),
    actorId,
  );
  await dragItemToActorSheet(page, {
    itemId,
    sheetId: actorSheetId,
    actorId,
  });
  return page.evaluate(
    ({ actorId, before }) =>
      game.actors.get(actorId).items.find((item) => !before.includes(item.id))
        .id,
    { actorId, before },
  );
}

async function loadWeapon(
  page,
  { actorId, actorSheetId, weaponId, ammoId, rounds = 30 },
) {
  await equipWeapon(page, { actorSheetId, actorId, itemId: weaponId });
  const actorSheet = page.locator(`#${actorSheetId}`);
  await actorSheet.locator('.navtabs-bottom a[data-tab="fight"]').click();
  await actorSheet
    .locator(
      `.bottom-content-section .item-action[data-item-id="${weaponId}"][data-action="select-ammo"]`,
    )
    .click();
  const loadDialog = page
    .locator(".application")
    .filter({ has: page.locator('select[name="selectedAmmo"]') });
  await expect(loadDialog.locator('select[name="selectedAmmo"]')).toHaveValue(
    ammoId,
  );
  await loadDialog
    .locator('button.cpr-dialog-button[data-action="confirm"]')
    .click();
  await page.waitForFunction(
    ({ actorId, weaponId, ammoId, rounds }) => {
      const weapon = game.actors.get(actorId).items.get(weaponId);
      return (
        weapon.system.magazine.value === rounds &&
        weapon.system.installedItems.list.includes(ammoId)
      );
    },
    { actorId, weaponId, ammoId, rounds },
  );
}

test.beforeEach(async ({ page }) => {
  await gotoReadyWorld(page);
});

test.setTimeout(180000);

test("transferring one loaded weapon preserves shared empty ammo used by the others (#1386)", async ({
  page: game,
}) => {
  const characterName = uniqueName("shared-ammo-character");
  const characterId = await createDocumentViaUI(game, {
    documentTab: "actors",
    type: "character",
    name: characterName,
  });
  let characterSheetId = await expectSheetRendered(game, {
    collection: "actors",
    id: characterId,
  });
  const containerId = await createDocumentViaUI(game, {
    documentTab: "actors",
    type: "container",
    name: uniqueName("shared-ammo-container"),
  });
  await expectSheetRendered(game, {
    collection: "actors",
    id: containerId,
  });
  await closeDocSheet(game, { collection: "actors", id: containerId });
  let containerSheetId;

  const weaponName = uniqueName("shared-ammo-rifle");
  const worldWeaponId = await createDocumentViaUI(game, {
    documentTab: "items",
    type: "weapon",
    name: weaponName,
  });
  const weaponSheetId = await expectSheetRendered(game, {
    collection: "items",
    id: worldWeaponId,
  });
  let weaponSheet = await openItemSettings(game, weaponSheetId);
  await weaponSheet
    .locator('select[name="system.weaponType"]')
    .selectOption("assaultRifle");
  await weaponSheet
    .locator('a.item-checkbox[data-target="system.isRanged"]')
    .click();
  await game.waitForFunction(
    (id) => game.items.get(id).system.isRanged === true,
    worldWeaponId,
  );
  await setItemField(game, {
    sheetId: weaponSheetId,
    itemId: worldWeaponId,
    name: "system.magazine.max",
    path: "system.magazine.max",
    value: 30,
  });
  weaponSheet = await openItemSettings(game, weaponSheetId);
  await weaponSheet.locator(".manage-installable-types").click();
  const installableDialog = game
    .locator(".application")
    .filter({ has: game.locator('input[name="selectedTypes"]') });
  await installableDialog
    .locator('input[name="selectedTypes"][value="ammo"]')
    .check();
  await installableDialog
    .locator('button.cpr-dialog-button[data-action="confirm"]')
    .click();
  await game.waitForFunction(
    (id) =>
      game.items.get(id).system.installedItems.allowedTypes.includes("ammo"),
    worldWeaponId,
  );
  weaponSheet = await openItemSettings(game, weaponSheetId);
  await weaponSheet.locator(".select-compatible-ammo").click();
  const compatibleDialog = game
    .locator(".application")
    .filter({ has: game.locator('input[name="selectedAmmo"]') });
  await compatibleDialog
    .locator('input[name="selectedAmmo"][value="rifle"]')
    .check();
  await compatibleDialog
    .locator('button.cpr-dialog-button[data-action="confirm"]')
    .click();
  await game.waitForFunction(
    (id) => game.items.get(id).system.ammoVariety.includes("rifle"),
    worldWeaponId,
  );
  await closeDocSheet(game, { collection: "items", id: worldWeaponId });

  const ammoName = uniqueName("shared-rifle-ammo");
  const worldAmmoId = await createDocumentViaUI(game, {
    documentTab: "items",
    type: "ammo",
    name: ammoName,
  });
  const ammoSheetId = await expectSheetRendered(game, {
    collection: "items",
    id: worldAmmoId,
  });
  const ammoSheet = await openItemSettings(game, ammoSheetId);
  await ammoSheet
    .locator('select[name="system.variety"]')
    .selectOption("rifle");
  await game.waitForFunction(
    (id) => game.items.get(id).system.variety === "rifle",
    worldAmmoId,
  );
  await setItemField(game, {
    sheetId: ammoSheetId,
    itemId: worldAmmoId,
    name: "system.amount",
    path: "system.amount",
    value: 99,
  });
  await closeDocSheet(game, { collection: "items", id: worldAmmoId });

  const ammoId = await dragWorldItemAndGetId(game, {
    actorId: characterId,
    actorSheetId: characterSheetId,
    itemId: worldAmmoId,
  });
  const weaponIds = [];
  for (let index = 0; index < 3; index += 1) {
    weaponIds.push(
      await dragWorldItemAndGetId(game, {
        actorId: characterId,
        actorSheetId: characterSheetId,
        itemId: worldWeaponId,
      }),
    );
  }
  for (const weaponId of weaponIds) {
    await loadWeapon(game, {
      actorId: characterId,
      actorSheetId: characterSheetId,
      weaponId,
      ammoId,
    });
  }

  containerSheetId = await reopenActorSheetViaUI(game, containerId);
  let layout = await placeSheetsSideBySide(game, {
    leftActorId: characterId,
    leftSheetId: characterSheetId,
    rightActorId: containerId,
    rightSheetId: containerSheetId,
  });
  await dragOwnedItemToActorSheet(game, {
    sourceActorId: characterId,
    sourceSheetId: characterSheetId,
    itemId: weaponIds[0],
    targetActorId: containerId,
    targetSheetId: containerSheetId,
    requireUiDrag: true,
    dropPosition: layout,
  });

  await game.evaluate(
    ({ actorId, ammoId }) =>
      game.actors.get(actorId).items.get(ammoId).sheet.render(true),
    { actorId: characterId, ammoId },
  );
  const ownedAmmoSheetId = await openOwnedItemSheet(game, {
    actorId: characterId,
    itemId: ammoId,
  });
  const ownedAmmoSheet = await openItemSettings(game, ownedAmmoSheetId);
  const amountInput = ownedAmmoSheet.locator('input[name="system.amount"]');
  await amountInput.fill("0");
  await amountInput.blur();
  await expect
    .poll(() =>
      game.evaluate(
        ({ actorId, ammoId }) =>
          game.actors.get(actorId).items.get(ammoId).system.amount,
        { actorId: characterId, ammoId },
      ),
    )
    .toBe(0);
  await closeOwnedItemSheet(game, { actorId: characterId, itemId: ammoId });

  await dragOwnedItemToActorSheet(game, {
    sourceActorId: characterId,
    sourceSheetId: characterSheetId,
    itemId: weaponIds[1],
    targetActorId: containerId,
    targetSheetId: containerSheetId,
    requireUiDrag: true,
    dropPosition: layout,
  });

  let state = await game.evaluate(
    ({ characterId, containerId, ammoId, remainingWeaponId }) => {
      const character = game.actors.get(characterId);
      const container = game.actors.get(containerId);
      const sourceAmmo = character.items.get(ammoId);
      const remainingWeapon = character.items.get(remainingWeaponId);
      const targetWeapons = container.itemTypes.weapon;
      const targetAmmo = container.itemTypes.ammo[0];
      return {
        sourceAmmoAmount: sourceAmmo?.system.amount,
        sourceAmmoInstalledIn: sourceAmmo?.system.installedIn,
        remainingMagazine: remainingWeapon?.system.magazine.value,
        remainingReferences: remainingWeapon?.system.installedItems.list,
        targetWeaponIds: targetWeapons.map((weapon) => weapon.id),
        targetAmmoId: targetAmmo?.id,
        targetAmmoAmount: targetAmmo?.system.amount,
        targetReferences: targetWeapons.map(
          (weapon) => weapon.system.installedItems.list,
        ),
      };
    },
    {
      characterId,
      containerId,
      ammoId,
      remainingWeaponId: weaponIds[2],
    },
  );
  expect(state.sourceAmmoAmount, JSON.stringify(state)).toBe(0);
  expect(state.sourceAmmoInstalledIn, JSON.stringify(state)).toEqual([
    weaponIds[2],
  ]);
  expect(state.remainingMagazine, JSON.stringify(state)).toBe(30);
  expect(state.remainingReferences, JSON.stringify(state)).toEqual([ammoId]);
  expect(state.targetAmmoAmount, JSON.stringify(state)).toBe(0);
  expect(state.targetWeaponIds, JSON.stringify(state)).toHaveLength(2);
  expect(state.targetReferences, JSON.stringify(state)).toEqual([
    [state.targetAmmoId],
    [state.targetAmmoId],
  ]);

  await closeDocSheet(game, { collection: "actors", id: characterId });
  await closeDocSheet(game, { collection: "actors", id: containerId });
  await reopenActorSheetViaUI(game, characterId);
  await closeDocSheet(game, { collection: "actors", id: characterId });
  containerSheetId = await reopenActorSheetViaUI(game, containerId);
  await positionActorSheet(game, { actorId: containerId, left: 8, top: 8 });

  await setTradePartnerWithWealth(game, containerSheetId, {
    partnerName: characterName,
    wealth: 999999,
  });

  const targetAmmoId = state.targetAmmoId;
  const remainingContainerWeaponId = state.targetWeaponIds[1];
  const ammoRows = game.locator(
    `#${containerSheetId} li.item[data-item-id="${targetAmmoId}"]`,
  );
  await expect(ammoRows.first()).toBeVisible();
  await expect(
    ammoRows.locator('a.item-action[data-action-type="purchase"]'),
  ).toHaveCount(0);
  await expect(
    ammoRows.locator('a.item-action[data-action-type="purchaseFraction"]'),
  ).toHaveCount(0);

  const sourceRow = game
    .locator(
      `#${containerSheetId} li.item[data-item-id="${state.targetWeaponIds[0]}"]`,
    )
    .first();
  await expect(sourceRow).toBeVisible();
  await sourceRow.locator('a.item-action[data-action-type="purchase"]').click();

  await game.waitForFunction(
    ({ characterId, containerId, purchasedWeaponId }) =>
      !game.actors.get(containerId).items.has(purchasedWeaponId) &&
      game.actors.get(characterId).itemTypes.weapon.length === 2,
    {
      characterId,
      containerId,
      purchasedWeaponId: state.targetWeaponIds[0],
    },
  );

  state = await game.evaluate(
    ({
      characterId,
      containerId,
      targetAmmoId,
      sourceAmmoId,
      remainingCharacterWeaponId,
      remainingContainerWeaponId,
    }) => {
      const character = game.actors.get(characterId);
      const container = game.actors.get(containerId);
      const sourceAmmo = container.items.get(targetAmmoId);
      const sourceWeapon = container.items.get(remainingContainerWeaponId);
      const targetAmmo = character.items.get(sourceAmmoId);
      const purchasedWeapon = character.itemTypes.weapon.find(
        (weapon) => weapon.id !== remainingCharacterWeaponId,
      );
      const purchasedAmmo = character.items.get(
        purchasedWeapon?.system.installedItems.list[0],
      );
      return {
        sourceAmmoAmount: sourceAmmo?.system.amount,
        sourceAmmoInstalledIn: sourceAmmo?.system.installedIn,
        sourceMagazine: sourceWeapon?.system.magazine.value,
        sourceWeaponReferences: sourceWeapon?.system.installedItems.list,
        targetAmmoAmount: targetAmmo?.system.amount,
        targetAmmoInstalledIn: targetAmmo?.system.installedIn,
        purchasedWeaponId: purchasedWeapon?.id,
        purchasedMagazine: purchasedWeapon?.system.magazine.value,
        purchasedWeaponReferences: purchasedWeapon?.system.installedItems.list,
        purchasedAmmoId: purchasedAmmo?.id,
        purchasedAmmoAmount: purchasedAmmo?.system.amount,
        purchasedAmmoInstalledIn: purchasedAmmo?.system.installedIn,
      };
    },
    {
      characterId,
      containerId,
      targetAmmoId,
      sourceAmmoId: ammoId,
      remainingCharacterWeaponId: weaponIds[2],
      remainingContainerWeaponId,
    },
  );
  expect(state.sourceAmmoAmount, JSON.stringify(state)).toBe(0);
  expect(state.sourceAmmoInstalledIn, JSON.stringify(state)).toEqual([
    remainingContainerWeaponId,
  ]);
  expect(state.sourceMagazine, JSON.stringify(state)).toBe(30);
  expect(state.sourceWeaponReferences, JSON.stringify(state)).toEqual([
    targetAmmoId,
  ]);
  expect(state.targetAmmoAmount, JSON.stringify(state)).toBe(0);
  expect(state.targetAmmoInstalledIn, JSON.stringify(state)).toEqual([
    weaponIds[2],
  ]);
  expect(state.purchasedMagazine, JSON.stringify(state)).toBe(30);
  expect(state.purchasedWeaponReferences, JSON.stringify(state)).toEqual([
    state.purchasedAmmoId,
  ]);
  expect(state.purchasedAmmoAmount, JSON.stringify(state)).toBe(0);
  expect(state.purchasedAmmoInstalledIn, JSON.stringify(state)).toEqual([
    state.purchasedWeaponId,
  ]);

  await closeDocSheet(game, { collection: "actors", id: characterId });
  await closeDocSheet(game, { collection: "actors", id: containerId });
});

test("taking and deleting a loaded pistol leave spare ammo in inventory", async ({
  page: gm,
  browser,
  baseURL,
}) => {
  const weaponName = uniqueName("loaded-pistol");
  const ammoName = uniqueName("basic-pistol-ammo");
  const weaponId = await createLoadableWeapon(gm, { name: weaponName });
  const ammoId = await createDocumentViaUI(gm, {
    documentTab: "items",
    type: "ammo",
    name: ammoName,
  });
  const ammoSheetId = await expectSheetRendered(gm, {
    collection: "items",
    id: ammoId,
  });
  await setItemField(gm, {
    sheetId: ammoSheetId,
    itemId: ammoId,
    name: "system.amount",
    path: "system.amount",
    value: 30,
  });
  await closeDocSheet(gm, { collection: "items", id: ammoId });

  const characterId = await createDocumentViaUI(gm, {
    documentTab: "actors",
    type: "character",
    name: uniqueName("stash-owner"),
  });
  const characterSheetId = await expectSheetRendered(gm, {
    collection: "actors",
    id: characterId,
  });
  const characterAmmoId = await dragWorldItemAndGetId(gm, {
    actorId: characterId,
    actorSheetId: characterSheetId,
    itemId: ammoId,
  });
  const characterWeaponId = await dragWorldItemAndGetId(gm, {
    actorId: characterId,
    actorSheetId: characterSheetId,
    itemId: weaponId,
  });
  await loadWeapon(gm, {
    actorId: characterId,
    actorSheetId: characterSheetId,
    weaponId: characterWeaponId,
    ammoId: characterAmmoId,
    rounds: 8,
  });

  const stashId = await createDocumentViaUI(gm, {
    documentTab: "actors",
    type: "container",
    name: uniqueName("spare-ammo-stash"),
  });
  const stashSheetId = await setContainerTypeViaUI(gm, stashId, "stash");
  const stashAmmoId = await dragWorldItemAndGetId(gm, {
    actorId: stashId,
    actorSheetId: stashSheetId,
    itemId: ammoId,
  });
  const dropPosition = await placeSheetsSideBySide(gm, {
    leftActorId: characterId,
    leftSheetId: characterSheetId,
    rightActorId: stashId,
    rightSheetId: stashSheetId,
  });
  await dragOwnedItemToActorSheet(gm, {
    sourceActorId: characterId,
    sourceSheetId: characterSheetId,
    itemId: characterWeaponId,
    targetActorId: stashId,
    targetSheetId: stashSheetId,
    requireUiDrag: true,
    dropPosition,
  });
  const stashWeaponId = await ownedItemIdByName(gm, stashId, weaponName);
  const linkedAmmo = await gm.evaluate(
    ({ stashId, stashWeaponId }) =>
      game.actors.get(stashId).items.get(stashWeaponId).system.installedItems
        .list,
    { stashId, stashWeaponId },
  );
  expect(linkedAmmo).toEqual([stashAmmoId]);

  await gm.evaluate(
    async (actorIds) => {
      const player = game.users.getName("E2E Player");
      for (const id of actorIds) {
        await game.actors.get(id).update({
          [`ownership.${player.id}`]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER,
        });
      }
    },
    [characterId, stashId],
  );

  const { context, page: player } = await openPlayerPage(browser, baseURL);
  try {
    const readStashAmmo = (sheetId) =>
      sheet(player, sheetId)
        .locator(`li.item.flexrow[data-item-id="${stashAmmoId}"]`)
        .locator(".item-detail");

    await test.step("Take moves eight loaded rounds and leaves all thirty spare rounds in the stash", async () => {
      await reopenActorSheetViaUI(player, characterId);
      let sheetId = await reopenActorSheetViaUI(player, stashId);
      await expect(readStashAmmo(sheetId).first()).toHaveText("30");
      await sheet(player, sheetId)
        .locator(FIELD.tradeWith)
        .selectOption(characterId);
      await purchaseAllViaUI(player, sheetId, weaponName);
      await expect
        .poll(() => ownedItemIdByName(player, stashId, weaponName))
        .toBeNull();

      sheetId = await closeAndReopenActorSheet(player, stashId);
      await expect(sheet(player, sheetId).getByText(weaponName)).toHaveCount(0);
      await expect.soft(readStashAmmo(sheetId)).toHaveText("30");
      await closeDocSheet(player, { collection: "actors", id: stashId });

      const gear = await activateGearTab(
        player,
        await closeAndReopenActorSheet(player, characterId),
      );
      const takenWeaponId = await ownedItemIdByName(
        player,
        characterId,
        weaponName,
      );
      const weaponRow = gear.locator(
        `li.item[data-item-id="${takenWeaponId}"]`,
      );
      await expect(weaponRow).toBeVisible();
      await expect(weaponRow.locator(".gear-amount")).toHaveText("8/8");
      await expect(
        gear.locator(
          `li[data-item-id="${characterAmmoId}"] .gear-amount-input`,
        ),
      ).toHaveValue("22");
    });

    await test.step("Delete installed items removes the pistol without deleting or refunding its spare ammo", async () => {
      const takenWeaponId = await ownedItemIdByName(
        player,
        characterId,
        weaponName,
      );
      const loadedAmmoId = await player.evaluate(
        ({ characterId, takenWeaponId }) =>
          game.actors.get(characterId).items.get(takenWeaponId).system
            .loadedAmmo?.id,
        { characterId, takenWeaponId },
      );
      expect(loadedAmmoId).toBe(characterAmmoId);
      const gear = await activateGearTab(
        player,
        await closeAndReopenActorSheet(player, characterId),
      );
      await gear
        .locator(
          `li[data-item-id="${takenWeaponId}"] [data-action-type="delete"]`,
        )
        .click();
      if (
        await player.evaluate(() =>
          game.settings.get(game.system.id, "deleteItemConfirmation"),
        )
      ) {
        await resolveYesNo(yesNoDialog(player), "yes");
      }
      const dialog = player.locator(".cpr-dialog").filter({
        has: player.locator('input[name="deleteInstalled"]'),
      });
      await dialog.locator('input[name="deleteInstalled"]').check();
      await dialog.locator('button[data-action="confirm"]').click();
      await expect
        .poll(() => ownedItemIdByName(player, characterId, weaponName))
        .toBeNull();
      const reopened = await activateGearTab(
        player,
        await closeAndReopenActorSheet(player, characterId),
      );
      await expect(reopened.getByText(weaponName)).toHaveCount(0);
      await expect
        .soft(
          reopened.locator(
            `li[data-item-id="${characterAmmoId}"] .gear-amount-input`,
          ),
        )
        .toHaveValue("22");
    });
  } finally {
    await context.close();
  }
});
