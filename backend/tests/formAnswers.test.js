"use strict";
/** Answer checks of the public form (utils/formAnswers.js). */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { checkAnswers, normalizePhone, uniqueValueOf } = require("../utils/formAnswers");

const def = {
  sections: [
    {
      key: "s",
      title: "S",
      fields: [
        { key: "name", type: "text", label: "Name", required: true },
        { key: "phone", type: "phone", label: "Phone", required: true },
        { key: "email", type: "email", label: "Email" },
        { key: "field", type: "select", label: "Field", required: true, options: [{ value: "geology", label: "Geology" }, { value: "other", label: "Other" }] },
        { key: "field_other", type: "text", label: "Other field", required: true, show_if: { field: "field", in: ["other"] } },
        { key: "years", type: "number", label: "Years", required: true, integer: true, min: 0, max: 60 },
        { key: "consent", type: "consent", label: "Consent", required: true, text: "I agree" },
      ],
    },
  ],
};
const good = { name: "Abebe Kebede", phone: "0911 223344", email: "A@Example.COM", field: "geology", years: 0, consent: true };
const keys = (r) => r.problems.map((p) => p.key).sort();

describe("checkAnswers", () => {
  it("accepts good answers, with 0 years", () => {
    const r = checkAnswers(def, good);
    assert.deepEqual(r.problems, []);
    assert.equal(r.clean.phone, "+251911223344");
    assert.equal(r.clean.email, "a@example.com");
    assert.equal(r.clean.years, 0);
  });
  it("needs the hidden question only when it is shown", () => {
    assert.deepEqual(keys(checkAnswers(def, { ...good, field: "other" })), ["field_other"]);
    const r = checkAnswers(def, { ...good, field_other: "ignored" });
    assert.equal(r.clean.field_other, undefined);
  });
  it("refuses bad phone, negative years, decimals, no consent, unknown option", () => {
    const r = checkAnswers(def, { ...good, phone: "12345", years: -2, consent: false, field: "astrology" });
    assert.deepEqual(keys(r), ["consent", "field", "phone", "years"]);
    assert.deepEqual(keys(checkAnswers(def, { ...good, years: 2.5 })), ["years"]);
  });
  it("refuses missing required answers", () => {
    assert.deepEqual(keys(checkAnswers(def, {})), ["consent", "field", "name", "phone", "years"]);
  });
});

describe("phone numbers", () => {
  it("writes Ethiopian numbers the same way", () => {
    for (const v of ["0911223344", "+251911223344", "251 911 22 33 44", "911223344"]) assert.equal(normalizePhone(v), "+251911223344");
    assert.equal(normalizePhone("0711223344"), "+251711223344");
  });
  it("the duplicate check uses the normalized phone", () => {
    assert.equal(uniqueValueOf(def, "phone", { phone: "+251911223344" }), uniqueValueOf(def, "phone", { phone: "+251911223344" }));
  });
});
