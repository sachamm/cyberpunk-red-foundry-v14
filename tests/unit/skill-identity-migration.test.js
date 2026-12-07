import { expect, it, vi } from "vitest";
import Migration from "../../src/modules/system/migrate/scripts/052-core-skill-identity.js";
import LOGGER from "../../src/modules/utils/cpr-logger.js";

it("reports unresolved core records as readable names and UUIDs without treating custom skills as failures", async () => {
  const migration = new Migration();
  const info = vi.spyOn(LOGGER, "log").mockImplementation(() => {});
  const warn = vi.spyOn(LOGGER, "warn").mockImplementation(() => {});
  try {
    await migration.updateItem({
      type: "skill",
      uuid: "Actor.a.Item.b",
      name: "Erste Hilfe",
      system: { core: true },
    });
    await migration.updateItem({
      type: "skill",
      uuid: "Item.custom",
      name: "Medicine",
      system: { core: false },
    });
    migration.report();
    expect(warn).toHaveBeenCalledOnce();
    expect(JSON.parse(info.mock.calls[0][0])).toEqual([
      { uuid: "Actor.a.Item.b", name: "Erste Hilfe" },
    ]);
  } finally {
    vi.restoreAllMocks();
  }
});
