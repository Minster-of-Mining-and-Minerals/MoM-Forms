"use strict";
/** Responses per day for the chart on the Forms page (utils/dailyCounts.js). */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { fillDays } = require("../utils/dailyCounts");

describe("fillDays", () => {
  it("fills missing days with 0 and ends on the last day", () => {
    assert.deepEqual(fillDays(new Map([["2026-12-22", 4]]), "2026-12-23", 3), [
      { day: "2026-12-21", count: 0 },
      { day: "2026-12-22", count: 4 },
      { day: "2026-12-23", count: 0 },
    ]);
  });
  it("crosses the end of a year", () => {
    assert.deepEqual(fillDays(new Map(), "2027-01-01", 2).map((d) => d.day), ["2026-12-31", "2027-01-01"]);
  });
});
