"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { makeShortId, freeShortId } = require("../utils/shortId");
const { windowState, hasPublicPage } = require("../services/formWindow");

test("short IDs have 5 characters and none that look alike", () => {
  for (let i = 0; i < 2000; i++) assert.match(makeShortId(), /^[2-9a-hjkmnp-z]{5}$/);
});

test("a short ID already in use is not given again", async () => {
  const refused = [];
  const id = await freeShortId(async (x) => refused.length < 3 && refused.push(x) > 0);
  assert.equal(refused.length, 3);
  assert.equal(id.length, 5);
  await assert.rejects(freeShortId(() => true));
});

test("only open and not-yet-open forms have a public page", () => {
  const now = new Date("2026-12-24T10:00:00Z");
  const form = { is_active: true, accepting: true, opens_at: null, closes_at: null };
  const shown = (over, published = true) => hasPublicPage({ ...form, ...over }, windowState({ ...form, ...over }, published, now), now);
  assert.equal(shown({}), true);
  assert.equal(shown({ opens_at: "2026-12-25T00:00:00Z" }), true);
  assert.equal(shown({ closes_at: "2026-12-24T10:00:00Z" }), false);
  assert.equal(shown({ accepting: false }), false);
  assert.equal(shown({ accepting: false, opens_at: "2026-12-25T00:00:00Z" }), false);
  assert.equal(shown({ is_active: false }), false);
  assert.equal(shown({}, false), false);
});
