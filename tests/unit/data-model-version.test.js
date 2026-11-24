import { describe, it, expect } from "vitest";
import {
  classifyMigration,
  parseDataModelVersion,
} from "../../src/modules/system/migrate/data-model-version.js";

/**
 * Test the dataModelVersion parse/classify helpers that back the
 * migration stamp fix.
 *
 * The literals below mirror the release-critical values for 0.93.0: latest
 * data model 50, minimum supported source 34 (system "0.89.3"), and the
 * assumed floor 38 (system 0.92.4) for worlds whose stamp is missing or lost.
 */
const LATEST_VERSION = 50;
const MINIMUM_VERSION = 34;
const ASSUMED_FLOOR_VERSION = 38;

const classify = (overrides = {}) =>
  classifyMigration({
    version: null,
    actorCount: 0,
    itemCount: 0,
    latestVersion: LATEST_VERSION,
    minimumVersion: MINIMUM_VERSION,
    assumedFloorVersion: ASSUMED_FLOOR_VERSION,
    ...overrides,
  });

describe("parseDataModelVersion", () => {
  it("parses the numeric strings Foundry settings store", () => {
    expect(parseDataModelVersion("40")).toBe(40);
    expect(parseDataModelVersion("34")).toBe(34);
    expect(parseDataModelVersion("50")).toBe(50);
  });

  it("trims surrounding whitespace", () => {
    expect(parseDataModelVersion(" 42 ")).toBe(42);
    expect(parseDataModelVersion("\t38\n")).toBe(38);
  });

  it("accepts plain integers", () => {
    expect(parseDataModelVersion(50)).toBe(50);
    expect(parseDataModelVersion(34)).toBe(34);
  });

  it("returns null for missing values", () => {
    expect(parseDataModelVersion(undefined)).toBeNull();
    expect(parseDataModelVersion(null)).toBeNull();
    expect(parseDataModelVersion("")).toBeNull();
  });

  it("returns null for the new-world sentinel and unparseable garbage", () => {
    expect(parseDataModelVersion("newCprWorld")).toBeNull();
    expect(parseDataModelVersion("garbage")).toBeNull();
    expect(parseDataModelVersion("v0.92.4")).toBeNull();
  });

  it("returns null for non-integer numbers and numeric-looking strings", () => {
    expect(parseDataModelVersion("40.5")).toBeNull();
    expect(parseDataModelVersion(40.5)).toBeNull();
    expect(parseDataModelVersion(NaN)).toBeNull();
    expect(parseDataModelVersion("-3")).toBeNull();
    expect(parseDataModelVersion(-3)).toBeNull();
  });

  it("parses zero as a valid (if ancient) version", () => {
    expect(parseDataModelVersion("0")).toBe(0);
  });
});

describe("classifyMigration", () => {
  it("stamps an empty world with the latest version silently", () => {
    expect(classify()).toEqual({ action: "stamp-latest" });
    expect(classify({ actorCount: 0, itemCount: 0 })).toEqual({
      action: "stamp-latest",
    });
  });

  it("assumes the floor version for a world with content but no usable stamp", () => {
    expect(classify({ actorCount: 1 })).toEqual({
      action: "assume-floor",
      fromVersion: ASSUMED_FLOOR_VERSION,
    });
    expect(classify({ itemCount: 3 })).toEqual({
      action: "assume-floor",
      fromVersion: ASSUMED_FLOOR_VERSION,
    });
    expect(classify({ actorCount: 2, itemCount: 7 })).toEqual({
      action: "assume-floor",
      fromVersion: ASSUMED_FLOOR_VERSION,
    });
  });

  it("does nothing for a world already at or beyond the latest version", () => {
    expect(classify({ version: LATEST_VERSION })).toEqual({ action: "none" });
    expect(classify({ version: LATEST_VERSION + 10 })).toEqual({
      action: "none",
    });
  });

  it("refuses to migrate from below the minimum supported version", () => {
    expect(classify({ version: MINIMUM_VERSION - 1 })).toEqual({
      action: "below-minimum",
      version: MINIMUM_VERSION - 1,
    });
    expect(classify({ version: 0 })).toEqual({
      action: "below-minimum",
      version: 0,
    });
  });

  it("migrates any in-range version, including exactly the minimum and floor", () => {
    expect(classify({ version: MINIMUM_VERSION })).toEqual({
      action: "migrate",
      fromVersion: MINIMUM_VERSION,
    });
    expect(classify({ version: ASSUMED_FLOOR_VERSION })).toEqual({
      action: "migrate",
      fromVersion: ASSUMED_FLOOR_VERSION,
    });
    expect(classify({ version: LATEST_VERSION - 1 })).toEqual({
      action: "migrate",
      fromVersion: LATEST_VERSION - 1,
    });
  });
});
