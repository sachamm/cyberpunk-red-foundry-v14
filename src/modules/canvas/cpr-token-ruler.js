/** Native v14 token ruler with Cyberpunk RED movement allowances. */
export default class CPRTokenRuler
  extends foundry.canvas.placeables.tokens.TokenRuler
{
  /**
   * Colour by cumulative movement cost, in the same scene units as the actor's
   * derived walk/run distances. Do not multiply by the scene's grid size again.
   * @param {object} waypoint
   * @returns {number|undefined}
   */
  _getMovementColor(waypoint) {
    const actor = this.token.actor;
    if (
      !["character", "mook"].includes(actor?.type) ||
      !waypoint.actionConfig?.visualize ||
      waypoint.actionConfig.teleport
    ) {
      return undefined;
    }
    const cost = waypoint.measurement?.cost;
    const walk =
      actor.system.derivedStats.walk.value + (actor.bonuses?.walk ?? 0);
    const run = actor.system.derivedStats.run.value + (actor.bonuses?.run ?? 0);
    if (typeof cost !== "number" || !Number.isFinite(walk + run)) {
      return undefined;
    }
    if (cost <= Math.max(0, walk)) return 0x00ff00;
    if (cost <= Math.max(0, run)) return 0xffff00;
    return 0xff0000;
  }

  /** @override */
  _getSegmentStyle(waypoint) {
    const style = super._getSegmentStyle(waypoint);
    const color = this._getMovementColor(waypoint);
    return color === undefined ? style : { ...style, color };
  }

  /** @override */
  _getGridHighlightStyle(waypoint, offset) {
    const style = super._getGridHighlightStyle(waypoint, offset);
    const color = this._getMovementColor(waypoint);
    return color === undefined ? style : { ...style, color };
  }

  /** @override */
  _shouldRenderWaypoint(waypoint) {
    // Core normally merges intermediate squares into one segment. Retain them
    // so a single drag can change colour at the walk and run boundaries.
    return (
      this._getMovementColor(waypoint) !== undefined ||
      super._shouldRenderWaypoint(waypoint)
    );
  }
}
