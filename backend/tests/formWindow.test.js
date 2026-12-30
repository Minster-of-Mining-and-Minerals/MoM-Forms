const test = require("node:test");
const assert = require("node:assert/strict");
const { windowState, hasPublicPage } = require("../services/formWindow");

const closes = Date.parse("2027-01-06T14:00:00Z");
const DAY = 86400e3;
const form = (extra) => ({ is_active: true, accepting: true, opens_at: null, closes_at: new Date(closes), closed_page_days: 7, ...extra });
const shown = (f, at) => {
  const now = new Date(at);
  return hasPublicPage(f, windowState(f, true, now), now);
};

test("the closed page is shown from the closing time until the chosen days are over", () => {
  assert.equal(windowState(form(), true, new Date(closes - 1)), "open");
  assert.equal(windowState(form(), true, new Date(closes)), "ended");
  assert.equal(shown(form(), closes), true);
  assert.equal(shown(form(), closes + 7 * DAY - 1), true);
  assert.equal(shown(form(), closes + 7 * DAY), false);
});
test("0 days: not found at once", () => {
  assert.equal(shown(form({ closed_page_days: 0 }), closes - 1), true);
  assert.equal(shown(form({ closed_page_days: 0 }), closes), false);
});
test("closed by hand or deactivated: not found, whatever the days", () => {
  for (const extra of [{ accepting: false }, { is_active: false }]) {
    assert.equal(shown(form(extra), closes - 1), false);
    assert.equal(shown(form(extra), closes + 1), false);
  }
});
test("open and not yet open forms have a page; without a closing time nothing ends", () => {
  assert.equal(shown(form({ closes_at: null }), closes + 100 * DAY), true);
  assert.equal(shown(form({ opens_at: new Date(closes - DAY) }), closes - 2 * DAY), true);
});
