"use strict";
/** Column sorting of list pages (utils/sortOrder.js): only allowed columns, both directions, empties last. */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { sortOrder, sortRows, naturalOrder, direction } = require("../utils/sortOrder");

const ALLOWED = {
  name: (dir) => [["name", dir]],
  team: (dir) => naturalOrder(`"team"."name"`, dir),
};
const FALLBACK = [["created_at", "DESC"]];
const TIE = [["user_id", "ASC"]];

describe("sortOrder", () => {
  it("uses the chosen column, ascending unless desc is asked, empties last", () => {
    assert.deepEqual(sortOrder({ sort: "name" }, ALLOWED, FALLBACK, TIE), [["name", "ASC NULLS LAST"], ...TIE]);
    assert.deepEqual(sortOrder({ sort: "name", order: "DESC" }, ALLOWED, FALLBACK, TIE), [["name", "DESC NULLS LAST"], ...TIE]);
    assert.equal(direction("anything else"), "ASC NULLS LAST");
  });
  it("keeps the normal order without a sort, or for a column that is not allowed", () => {
    assert.equal(sortOrder({}, ALLOWED, FALLBACK, TIE), FALLBACK);
    assert.equal(sortOrder({ sort: "password" }, ALLOWED, FALLBACK, TIE), FALLBACK);
    assert.equal(sortOrder({ sort: "constructor" }, ALLOWED, FALLBACK, TIE), FALLBACK);
    assert.equal(sortOrder({ sort: "__proto__" }, ALLOWED, FALLBACK, TIE), FALLBACK);
    assert.equal(sortOrder({ sort: ["name", "team"] }, ALLOWED, FALLBACK, TIE), FALLBACK);
  });
  it("sorts text with numbers the way people read it (Team 2 before Team 12)", () => {
    const [text, number] = sortOrder({ sort: "team" }, ALLOWED, FALLBACK);
    assert.match(text[0].val, /regexp_replace\(lower\("team"\."name"\)/);
    assert.match(number[0].val, /::numeric/);
    assert.equal(text[1], "ASC NULLS LAST");
  });
});

describe("sortRows (lists built in code)", () => {
  const rows = [{ n: "Team 12" }, { n: null }, { n: "team 2" }, { n: "Team 1" }];
  const by = { n: (r) => r.n };
  it("sorts both ways and keeps empty values last", () => {
    assert.deepEqual(sortRows(rows, { sort: "n" }, by).map((r) => r.n), ["Team 1", "team 2", "Team 12", null]);
    assert.deepEqual(sortRows(rows, { sort: "n", order: "desc" }, by).map((r) => r.n), ["Team 12", "team 2", "Team 1", null]);
  });
  it("leaves the order alone for an unknown column", () => {
    assert.deepEqual(sortRows(rows, { sort: "x" }, by), rows);
  });
});
