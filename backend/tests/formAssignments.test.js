const test = require("node:test");
const assert = require("node:assert/strict");
const { planAssignments } = require("../utils/formAssignments");

test("adds what is new and removes what is no longer wanted", () => {
  assert.deepEqual(planAssignments(["a", "b"], ["b", "c"]), { add: ["c"], remove: ["a"], refused: [] });
});
test("an empty list takes every form away; the same list changes nothing", () => {
  assert.deepEqual(planAssignments(["a", "b"], []), { add: [], remove: ["a", "b"], refused: [] });
  assert.deepEqual(planAssignments(["a"], ["a", "a"]), { add: [], remove: [], refused: [] });
});
test("someone who sees only some forms can't give others, nor take them away", () => {
  assert.deepEqual(planAssignments(["a", "x"], ["b", "y"], ["a", "b"]), { add: ["b"], remove: ["a"], refused: ["y"] });
});
test("with no forms of their own they can change nothing", () => {
  assert.deepEqual(planAssignments(["a"], ["b"], []), { add: [], remove: [], refused: ["b"] });
});
