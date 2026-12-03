import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let CPRTokenRuler;
let ruler;

beforeEach(async () => {
  vi.resetModules();
  // Foundry's overridable instance methods need no state in this thin shim.
  /* eslint-disable class-methods-use-this */
  class TokenRuler {
    _getSegmentStyle() {
      return { width: 4, color: 0x123456, alpha: 1 };
    }
    _getGridHighlightStyle() {
      return { color: 0x123456, alpha: 0.5 };
    }
    _shouldRenderWaypoint(waypoint) {
      return !waypoint.intermediate;
    }
  }
  /* eslint-enable class-methods-use-this */
  vi.stubGlobal("foundry", {
    canvas: { placeables: { tokens: { TokenRuler } } },
  });
  ({ default: CPRTokenRuler } =
    await import("../../src/modules/canvas/cpr-token-ruler.js"));
  ruler = new CPRTokenRuler();
  ruler.token = {
    actor: {
      type: "character",
      system: { derivedStats: { walk: { value: 14 }, run: { value: 28 } } },
      bonuses: { walk: 0, run: 0 },
    },
  };
});

afterEach(() => vi.unstubAllGlobals());

function waypoint(cost) {
  return {
    intermediate: true,
    actionConfig: { visualize: true, teleport: false },
    measurement: { cost, distance: cost },
  };
}

describe("native token movement bands", () => {
  it.each([1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 20])(
    "uses the actor's MOVE %i allowances rather than a fixed MOVE 7 threshold",
    (move) => {
      ruler.token.actor.system.derivedStats = {
        walk: { value: move * 2 },
        run: { value: move * 4 },
      };
      expect(ruler._getSegmentStyle(waypoint(move * 2)).color).toBe(0x00ff00);
      expect(ruler._getSegmentStyle(waypoint(move * 2 + 2)).color).toBe(
        0xffff00,
      );
      expect(ruler._getSegmentStyle(waypoint(move * 4)).color).toBe(0xffff00);
      expect(ruler._getSegmentStyle(waypoint(move * 4 + 2)).color).toBe(
        0xff0000,
      );
    },
  );
  it.each([
    [14, 7, 0, 0],
    [16, 7, 1, 0],
    [28, 7, 7, 0],
    [30, 7, 7, 1],
    [32, 7, 7, 2],
  ])(
    "colours a %i metre MOVE 7 path square by square",
    (distance, ...counts) => {
      const colors = [];
      for (let cost = 2; cost <= distance; cost += 2) {
        const point = waypoint(cost);
        const segment = ruler._getSegmentStyle(point);
        const highlight = ruler._getGridHighlightStyle(point, {});
        expect(highlight.color).toBe(segment.color);
        expect(segment).toMatchObject({ width: 4, alpha: 1 });
        expect(highlight.alpha).toBe(0.5);
        expect(ruler._shouldRenderWaypoint(point)).toBe(true);
        colors.push(segment.color);
      }
      expect(
        [0x00ff00, 0xffff00, 0xff0000].map(
          (color) => colors.filter((c) => c === color).length,
        ),
      ).toEqual(counts);
    },
  );

  it("uses cumulative cost rather than segment cost or straight-line distance", () => {
    const point = waypoint(30);
    point.cost = 2;
    point.measurement.distance = 12;
    expect(ruler._getSegmentStyle(point).color).toBe(0xff0000);
  });

  it("uses modified walking and running allowances for mooks too", () => {
    ruler.token.actor.type = "mook";
    ruler.token.actor.bonuses = { walk: -4, run: -8 };
    expect(ruler._getSegmentStyle(waypoint(10)).color).toBe(0x00ff00);
    expect(ruler._getSegmentStyle(waypoint(12)).color).toBe(0xffff00);
    expect(ruler._getSegmentStyle(waypoint(22)).color).toBe(0xff0000);
  });

  it("marks any movement red when the allowance is zero", () => {
    ruler.token.actor.system.derivedStats = {
      walk: { value: 0 },
      run: { value: 0 },
    };
    expect(ruler._getSegmentStyle(waypoint(2)).color).toBe(0xff0000);
  });

  it("preserves core rendering for nonphysical actors and teleports", () => {
    for (const type of ["blackIce", "demon", "container", undefined]) {
      ruler.token.actor.type = type;
      expect(ruler._getSegmentStyle(waypoint(32)).color).toBe(0x123456);
      expect(ruler._shouldRenderWaypoint(waypoint(32))).toBe(false);
    }
    ruler.token.actor.type = "character";
    const point = waypoint(32);
    point.actionConfig.teleport = true;
    expect(ruler._getSegmentStyle(point).color).toBe(0x123456);
    expect(ruler._getGridHighlightStyle(point, {}).color).toBe(0x123456);
    expect(ruler._shouldRenderWaypoint(point)).toBe(false);
  });

  it("preserves core rendering when no actor or movement measurement exists", () => {
    expect(ruler._getSegmentStyle({}).color).toBe(0x123456);
    ruler.token.actor = null;
    expect(ruler._getGridHighlightStyle(waypoint(32), {}).color).toBe(0x123456);
  });
});
