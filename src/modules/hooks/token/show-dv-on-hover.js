import { dvHoverDisplay } from "../../canvas/cpr-dv-hover.js";
import { clearDvTableCache } from "../../utils/cpr-dv.js";
import LOGGER from "../../utils/cpr-logger.js";

export default function showDvOnHover() {
  const refresh = () =>
    dvHoverDisplay.refresh().catch((error) => LOGGER.error(error));
  Hooks.on("hoverToken", (token, hovered) => {
    dvHoverDisplay.setHovered(token, hovered);
    refresh();
  });
  for (const event of [
    "updateCombat",
    "updateActor",
    "createItem",
    "updateItem",
    "deleteItem",
    "updateUser",
  ]) {
    Hooks.on(event, refresh);
  }
  Hooks.on("refreshToken", (token) => {
    if (
      token === dvHoverDisplay.target ||
      token === game.combat?.combatant?.token?.object
    )
      refresh();
  });
  Hooks.on("updateToken", refresh);
  Hooks.on("deleteToken", () => dvHoverDisplay.clear());
  Hooks.on("deleteCombat", () => dvHoverDisplay.clear());
  Hooks.on("canvasTearDown", () => dvHoverDisplay.reset());
  for (const event of [
    "createRollTable",
    "updateRollTable",
    "deleteRollTable",
    "createTableResult",
    "updateTableResult",
    "deleteTableResult",
  ]) {
    Hooks.on(event, () => {
      clearDvTableCache();
      refresh();
    });
  }
  Hooks.on("updateSetting", (setting) => {
    if (setting.key === `${game.system.id}.dvRollTableCompendium`) {
      clearDvTableCache();
      refresh();
    }
  });
}
