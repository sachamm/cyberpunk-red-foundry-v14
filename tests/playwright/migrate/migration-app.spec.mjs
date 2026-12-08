import { test, expect } from "@playwright/test";
import { gotoReadyWorld } from "../../../tools/playwright/session/world.mjs";

test.beforeEach(async ({ page }) => {
  await gotoReadyWorld(page);
});

test("return to setup honors the migration app setting", async ({
  page: gamePage,
}) => {
  const result = await gamePage.evaluate(async () => {
    const { default: DEV_MODE } = await import(
      `/systems/${game.system.id}/modules/system/devMode.js`
    );
    const { default: MigrationApp } = await import(
      `/systems/${game.system.id}/modules/system/migrate/migration-app.js`
    );

    const { migrations } = DEV_MODE;
    const originalReturnToSetup = migrations.app.returnToSetup;
    const hadLegacyReturnToSetup = Object.hasOwn(migrations, "returnToSetup");
    const originalLegacyReturnToSetup = migrations.returnToSetup;
    const hadOwnShutDown = Object.hasOwn(game, "shutDown");
    const originalShutDown = game.shutDown;
    let configuredReturnToSetup;
    let rejected = false;
    let shutDownCalls = 0;

    try {
      migrations.app.returnToSetup = true;
      delete migrations.returnToSetup;
      configuredReturnToSetup = migrations.app.returnToSetup;
      game.shutDown = () => {
        shutDownCalls += 1;
      };
      MigrationApp.returnToSetup.call({
        currentPhase: "userConfirm",
        rejectMigration: () => {
          rejected = true;
        },
        errorPhase: null,
      });
    } finally {
      migrations.app.returnToSetup = originalReturnToSetup;
      if (hadLegacyReturnToSetup) {
        migrations.returnToSetup = originalLegacyReturnToSetup;
      } else {
        delete migrations.returnToSetup;
      }
      if (hadOwnShutDown) game.shutDown = originalShutDown;
      else delete game.shutDown;
    }

    return {
      configuredReturnToSetup,
      rejected,
      shutDownCalls,
    };
  });

  expect(result).toEqual({
    configuredReturnToSetup: true,
    rejected: true,
    shutDownCalls: 1,
  });
});

test("deactivated modules are unticked with warning tooltip, Module Management button highlights, and clicking prompts", async ({
  page: game,
}) => {
  const fakeActiveId = "test-active-cpr-mod";
  const fakeInactiveId = "test-inactive-cpr-mod";

  const {
    expectedInactiveTooltip,
    expectedInactiveNotice,
    expectedDialogTitle,
    originalSavedMods,
  } = await game.evaluate(
    async ({ activeId, inactiveId }) => {
      const { default: MigrationApp } = await import(
        `/systems/${game.system.id}/modules/system/migrate/migration-app.js`
      );

      const savedMods = game.settings.get(game.system.id, "moduleMigrationIds");
      await game.settings.set(game.system.id, "moduleMigrationIds", [
        activeId,
        inactiveId,
      ]);

      // Use real foundry.packages.Module instances so Foundry's ModuleManagement
      // can render them without missing DataModel properties (relationships, compatibility, etc.).
      const makeModule = (id, title, active) =>
        new foundry.packages.Module(
          {
            id,
            title,
            active,
            version: "1.0.0",
            compatibility: {
              minimum: game.version,
              verified: game.version,
            },
            packs: [
              {
                id: `${id}.items`,
                name: "items",
                label: "Items",
                type: "Item",
                system: game.system.id,
                path: "packs/items",
              },
            ],
          },
          { active },
        );

      game.modules.set(
        activeId,
        makeModule(activeId, "Test Active Module", true),
      );
      game.modules.set(
        inactiveId,
        makeModule(inactiveId, "Test Inactive Module", false),
      );

      const app = new MigrationApp({
        migrationRunner: game.cpr.MigrationRunner,
      });
      await app.render({ force: true });

      return {
        expectedInactiveTooltip: game.i18n.localize(
          "CPR.migration.app.inactiveModuleTooltip",
        ),
        expectedInactiveNotice: game.i18n.localize(
          "CPR.migration.app.inactiveModulesNotice",
        ),
        expectedDialogTitle: game.i18n.localize(
          "CPR.migration.app.inactiveModuleDialogTitle",
        ),
        originalSavedMods: savedMods,
      };
    },
    { activeId: fakeActiveId, inactiveId: fakeInactiveId },
  );

  const migrationApp = game.locator("#cpr-migration");
  const activeLabel = migrationApp.locator(
    `label[data-module-id="${fakeActiveId}"]`,
  );
  const inactiveLabel = migrationApp.locator(
    `label[data-module-id="${fakeInactiveId}"]`,
  );
  const inactiveCheckbox = inactiveLabel.locator('input[type="checkbox"]');
  const modMgmtBtn = migrationApp.locator(
    'button[data-action="openModuleManagement"]',
  );
  const confirmDialog = game.locator("dialog.cpr-dialog");
  const modMgmtWindow = game.locator("#module-management");
  const backdrop = game.locator(".cpr-migration-backdrop");

  try {
    await test.step("renders inactive module unticked with warning tooltip and highlighted Module Management button", async () => {
      await expect(migrationApp).toBeVisible();
      await expect(backdrop).toBeVisible();
      await expect(game.locator("#interface")).toHaveJSProperty("inert", true);

      await expect(activeLabel.locator('input[type="checkbox"]')).toBeChecked();
      await expect(activeLabel.locator(".inactive-module-warning")).toHaveCount(
        0,
      );

      await expect(inactiveCheckbox).not.toBeChecked();
      const warningIcon = inactiveLabel.locator(".inactive-module-warning");
      await expect(warningIcon).toBeVisible();
      await expect(warningIcon).toHaveAttribute(
        "data-tooltip",
        expectedInactiveTooltip,
      );
      expect(expectedInactiveTooltip).not.toBe(
        "CPR.migration.app.inactiveModuleTooltip",
      );

      await expect(modMgmtBtn).toBeVisible();
      await expect(modMgmtBtn).toHaveClass(/has-inactive-modules/);
      await expect(modMgmtBtn).toContainText(expectedInactiveNotice);
    });

    await test.step("clicking an inactive module prompts and Dismiss keeps it unchecked", async () => {
      await inactiveCheckbox.click();
      await expect(confirmDialog).toBeVisible();
      await expect(confirmDialog).toContainText(expectedDialogTitle);
      await expect(confirmDialog).toContainText("Test Inactive Module");

      await confirmDialog.locator('button[data-action="no"]').click();
      await expect(confirmDialog).toBeHidden();
      await expect(inactiveCheckbox).not.toBeChecked();
    });

    await test.step("choosing Module Management from the prompt opens it above the locked background", async () => {
      await inactiveCheckbox.click();
      await expect(confirmDialog).toBeVisible();

      await confirmDialog.locator('button[data-action="yes"]').click();
      await expect(confirmDialog).toBeHidden();
      await expect(modMgmtWindow).toBeVisible();
      await expect(backdrop).toBeVisible();
      await expect(game.locator("#interface")).toHaveJSProperty("inert", true);
      await expect(inactiveCheckbox).not.toBeChecked();

      await modMgmtWindow.locator('[data-action="close"]').click();
      await expect(modMgmtWindow).toBeHidden();
    });

    await test.step("a post-save reload DialogV2 stays visible and interactive above MigrationApp", async () => {
      await game.evaluate(async () => {
        const reloadDialog = new foundry.applications.api.DialogV2({
          id: "test-reload-confirm",
          window: { title: "Reload Application" },
          content: "<p>Reload?</p>",
          buttons: [{ action: "no", label: "No" }],
          modal: false,
        });
        await reloadDialog.render({ force: true });
      });

      const reloadDialog = game.locator("#test-reload-confirm");
      await expect(reloadDialog).toBeVisible();
      await expect(backdrop).toBeVisible();
      await reloadDialog.locator('button[data-action="no"]').click();
      await expect(reloadDialog).toBeHidden();
    });
  } finally {
    await game.evaluate(
      async ({ activeId, inactiveId, savedMods }) => {
        const app = foundry.applications.instances.get("cpr-migration");
        if (app?.element) {
          app.element.close();
          app.element.remove();
          foundry.applications.instances.delete(app.id);
        }
        document.querySelector(".cpr-migration-backdrop")?.remove();
        for (const id of ["board", "interface"]) {
          const el = document.getElementById(id);
          if (el) el.inert = false;
        }
        game.modules.delete(activeId);
        game.modules.delete(inactiveId);
        await game.settings.set(
          game.system.id,
          "moduleMigrationIds",
          savedMods,
        );
      },
      {
        activeId: fakeActiveId,
        inactiveId: fakeInactiveId,
        savedMods: originalSavedMods,
      },
    );
  }
});
