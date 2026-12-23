"use strict";
/** The name shown on the Previous / Next buttons of a response (utils/respondentName.js). */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { respondentName } = require("../utils/respondentName");

const form = (...fields) => ({ sections: [{ key: "s", title: "S", fields }] });

describe("respondentName", () => {
  it("is the answer to a first short text question", () => {
    const d = form({ key: "cv", type: "file", label: "CV" }, { key: "full_name", type: "text", label: "Full name" }, { key: "phone", type: "phone", label: "Phone" });
    assert.equal(respondentName(d, { full_name: " Hanna Girma " }), "Hanna Girma");
    assert.equal(respondentName(d, {}), null);
    assert.equal(respondentName(d, null), null);
  });
  it("is empty for a form that starts with another kind of question", () => {
    assert.equal(respondentName(form({ key: "well", type: "long_text", label: "What went well?" }, { key: "x", type: "text", label: "X" }), { well: "Everything", x: "y" }), null);
  });
});
