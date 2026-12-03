import { test, expect } from "@playwright/test";
import {
  gotoReadyWorld,
  reloadReadyWorld,
} from "../../../tools/playwright/session/world.mjs";

const OLD_UUID =
  "Compendium.cyberpunk-red-dlc.dlc_weapons.Item.fUo0HrfEC83Wb7wj";
const NEW_UUID =
  "Compendium.cyberpunk-red-core.dlc_weapons.Item.fUo0HrfEC83Wb7wj";
const OLD_IMG = "modules/cyberpunk-red-dlc/icons/dlc/status/sixgun.svg";
const NEW_IMG = "systems/cyberpunk-red-core/dlc/icons/dlc/status/sixgun.svg";

test("already-imported DLC content migrates in place without duplicates or lost customizations", async ({
  page,
}) => {
  test.setTimeout(180000);
  await gotoReadyWorld(page);
  const ids = await page.evaluate(
    async ({ oldUuid, newUuid, oldImg }) => {
      const originalVersion = game.settings.get(
        game.system.id,
        "dataModelVersion",
      );
      const oldTableSetting = game.settings.get(
        game.system.id,
        "netArchRollTableCompendium",
      );
      const source = await fromUuid(newUuid);
      const data = source.toObject();
      delete data._id;
      data.folder = null;
      data.name = "Customized imported DLC gun";
      data.img = oldImg;
      data.system.damage = "9d6";
      data.system.attackmod = 4;
      data.system.description.value = `<p>Keep my notes. @UUID[${oldUuid}]{My custom label}</p>`;
      data.flags = {
        core: { sourceId: oldUuid },
        world: { notes: "Keep this customization" },
        [game.system.id]: { _migration: { current: 50 } },
      };
      const item = await Item.create(data);
      const actor = await Actor.create({
        name: "Existing DLC owner",
        type: "character",
        img: oldImg,
        prototypeToken: { texture: { src: oldImg } },
        flags: { [game.system.id]: { _migration: { current: 50 } } },
        items: [{ ...data, name: "Owned customized DLC gun" }],
      });
      const owned = actor.items.getName("Owned customized DLC gun").toObject();
      owned.name = "Independent customized DLC gun";
      owned.system.damage = "11d6";
      const scene = await Scene.create({
        name: "Existing DLC scene",
        width: 1000,
        height: 1000,
        grid: { size: 100, type: 1 },
        thumb: oldImg,
        flags: { world: { image: oldImg } },
        tiles: [
          { texture: { src: oldImg }, x: 0, y: 0, width: 100, height: 100 },
        ],
      });
      const [token] = await scene.createEmbeddedDocuments("Token", [
        {
          name: "Independent DLC owner",
          actorId: actor.id,
          actorLink: false,
          x: 200,
          y: 200,
          texture: { src: oldImg },
          delta: {
            items: [owned],
            flags: { [game.system.id]: { _migration: { current: 50 } } },
          },
        },
      ]);
      const journal = await JournalEntry.create({
        name: "Existing DLC notes",
        pages: [
          {
            name: "Custom page",
            type: "text",
            text: {
              content: `@UUID[${oldUuid}]{Custom page label}<img src="${oldImg}">`,
            },
          },
        ],
      });
      const table = await RollTable.create({
        name: "Existing DLC table",
        formula: "1d1",
        results: [
          {
            type: "document",
            documentUuid: oldUuid,
            img: oldImg,
            range: [1, 1],
            weight: 1,
          },
        ],
      });
      const macro = await Macro.create({
        name: "Existing DLC macro",
        type: "script",
        img: oldImg,
        command: `await fromUuid("${oldUuid}"); // Keep my macro code`,
      });
      const packs = [];
      for (const document of [item, table]) {
        const pack = await CompendiumCollection.createCompendium({
          label: `Existing DLC ${document.documentName}`,
          name: `existing-dlc-${document.documentName.toLowerCase()}-${foundry.utils.randomID().toLowerCase()}`,
          type: document.documentName,
          package: game.world.id,
        });
        await pack.configure({ locked: false });
        const packed = await pack.importDocument(document);
        await pack.configure({ locked: true });
        packs.push({
          collection: pack.collection,
          document: packed.id,
          type: document.documentName,
        });
      }
      await game.settings.set(
        game.system.id,
        "netArchRollTableCompendium",
        "cyberpunk-red-dlc.dlc_rolltables",
      );
      await game.settings.set(game.system.id, "dataModelVersion", "50");
      return {
        item: item.id,
        actor: actor.id,
        owned: actor.items.getName("Owned customized DLC gun").id,
        token: token.id,
        scene: scene.id,
        tile: scene.tiles.contents[0].id,
        journal: journal.id,
        page: journal.pages.contents[0].id,
        table: table.id,
        result: table.results.contents[0].id,
        macro: macro.id,
        packs,
        originalVersion,
        oldTableSetting,
        counts: {
          items: game.items.size,
          actors: game.actors.size,
          inventory: actor.items.size,
          tokens: scene.tokens.size,
        },
      };
    },
    { oldUuid: OLD_UUID, newUuid: NEW_UUID, oldImg: OLD_IMG },
  );

  try {
    await page.reload();
    const confirm = page.locator(
      '#cpr-migration [data-action="confirmMigration"]',
    );
    await expect(confirm).toBeVisible();
    await confirm.hover();
    await page.mouse.down();
    await expect(confirm).toHaveCount(0);
    await page.mouse.up();
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const runner = game.cpr.MigrationRunner;
            return runner.error
              ? runner.error.cause?.stack
              : runner.migrationSuccessful;
          }),
        { timeout: 90000 },
      )
      .toBe(true);
    await reloadReadyWorld(page);

    const migrated = await page.evaluate(async (ids) => {
      const item = game.items.get(ids.item);
      const actor = game.actors.get(ids.actor);
      const owned = actor.items.get(ids.owned);
      const scene = game.scenes.get(ids.scene);
      const token = scene.tokens.get(ids.token);
      const table = game.tables.get(ids.table);
      const packed = [];
      for (const entry of ids.packs) {
        const pack = game.packs.get(entry.collection);
        const doc = await pack.getDocument(entry.document);
        packed.push({
          type: entry.type,
          id: doc.id,
          size: (await pack.getIndex()).size,
          locked: pack.locked,
          data: doc.toObject(),
        });
      }
      return {
        version: game.settings.get(game.system.id, "dataModelVersion"),
        counts: {
          items: game.items.size,
          actors: game.actors.size,
          inventory: actor.items.size,
          tokens: scene.tokens.size,
        },
        item: item.toObject(),
        owned: owned.toObject(),
        actorImg: actor.img,
        tokenImg: token.texture.src,
        tokenWeapon: token.actor.items.get(ids.owned).toObject(),
        tileImg: scene.tiles.get(ids.tile).texture.src,
        sceneImg: scene.flags.world.image,
        pageContent: game.journal.get(ids.journal).pages.get(ids.page).text
          .content,
        result: table.results.get(ids.result).toObject(),
        macro: game.macros.get(ids.macro).toObject(),
        tableSetting: game.settings.get(
          game.system.id,
          "netArchRollTableCompendium",
        ),
        resolved: (await fromUuid(item.flags.core.sourceId))?.id,
        imageStatus: (await fetch(item.img)).status,
        packed,
      };
    }, ids);
    expect(String(migrated.version)).toBe("51");
    expect(migrated.counts).toEqual(ids.counts);
    for (const [item, id, name, damage] of [
      [migrated.item, ids.item, "Customized imported DLC gun", "9d6"],
      [migrated.owned, ids.owned, "Owned customized DLC gun", "9d6"],
      [
        migrated.tokenWeapon,
        ids.owned,
        "Independent customized DLC gun",
        "11d6",
      ],
    ]) {
      expect(item._id).toBe(id);
      expect(item.name).toBe(name);
      expect(item.system.damage).toBe(damage);
      expect(item.system.attackmod).toBe(4);
      expect(item.flags.world.notes).toBe("Keep this customization");
      expect(item.flags.core.sourceId, name).toBe(NEW_UUID);
      expect(item.system.description.value).toContain(
        `@UUID[${NEW_UUID}]{My custom label}`,
      );
      expect(item.img).toBe(NEW_IMG);
    }
    expect([
      migrated.actorImg,
      migrated.tokenImg,
      migrated.tileImg,
      migrated.sceneImg,
    ]).toEqual(Array(4).fill(NEW_IMG));
    expect(migrated.pageContent).toContain(NEW_UUID);
    expect(migrated.pageContent).toContain(NEW_IMG);
    expect(migrated.result._id).toBe(ids.result);
    expect(migrated.result.documentUuid).toBe(NEW_UUID);
    expect(migrated.macro._id).toBe(ids.macro);
    expect(migrated.macro.command).toBe(
      `await fromUuid("${NEW_UUID}"); // Keep my macro code`,
    );
    expect(migrated.tableSetting).toBe("cyberpunk-red-core.dlc_rolltables");
    expect(migrated.resolved).toBe("fUo0HrfEC83Wb7wj");
    expect(migrated.imageStatus).toBe(200);
    for (const packed of migrated.packed) {
      expect(packed.locked).toBe(true);
      expect(packed.size).toBe(1);
      expect(packed.id).toBe(
        ids.packs.find((p) => p.type === packed.type).document,
      );
      expect(JSON.stringify(packed.data)).not.toContain("cyberpunk-red-dlc");
    }
    const idempotent = await page.evaluate(async (ids) => {
      const { default: Migration } = await import(
        `/systems/${game.system.id}/modules/system/migrate/scripts/051-bundle-dlc-references.js`
      );
      const before = game.items.get(ids.item).toObject();
      const migration = new Migration();
      const data = structuredClone(before);
      await migration.updateItem(data);
      await migration.migrateMisc();
      return {
        sameItemData: JSON.stringify(data) === JSON.stringify(before),
        counts: {
          items: game.items.size,
          actors: game.actors.size,
          inventory: game.actors.get(ids.actor).items.size,
          tokens: game.scenes.get(ids.scene).tokens.size,
        },
      };
    }, ids);
    expect(idempotent.sameItemData).toBe(true);
    expect(idempotent.counts).toEqual(ids.counts);
  } finally {
    await page.evaluate(async (ids) => {
      await game.settings.set(
        game.system.id,
        "dataModelVersion",
        ids.originalVersion,
      );
      await game.settings.set(
        game.system.id,
        "netArchRollTableCompendium",
        ids.oldTableSetting,
      );
      for (const entry of ids.packs) {
        const pack = game.packs.get(entry.collection);
        if (pack) {
          await pack.configure({ locked: false });
          await pack.deleteCompendium();
        }
      }
      await game.scenes.get(ids.scene)?.delete();
      await game.actors.get(ids.actor)?.delete();
      await game.items.get(ids.item)?.delete();
      await game.journal.get(ids.journal)?.delete();
      await game.tables.get(ids.table)?.delete();
      await game.macros.get(ids.macro)?.delete();
    }, ids);
  }
});
