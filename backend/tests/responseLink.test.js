const test = require("node:test");
const assert = require("node:assert/strict");
const { responseLink } = require("../utils/responseLink");

test("the cell shows a label and links to the response on the first site address", () => {
  const before = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = "https://forms.example.org/, https://other.example.org";
  try {
    assert.deepEqual(responseLink("abc"), { formula: 'HYPERLINK("https://forms.example.org/en/responses/abc","Open response")', result: "Open response" });
  } finally {
    if (before === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = before;
  }
});
