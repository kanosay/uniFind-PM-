// Plain-JS logic used by the React contexts/pages.  npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_COMPARE, addToSlots, parseSlots, pruneSlots, removeFromSlots } from "./compareSlots.js";
import { groupUnits } from "./unitGroups.js";

test("parseSlots always returns 3 de-duplicated string slots", () => {
  assert.equal(MAX_COMPARE, 3);
  assert.deepEqual(parseSlots(null), ["", "", ""]);
  assert.deepEqual(parseSlots("garbage{"), ["", "", ""]);
  assert.deepEqual(parseSlots('{"a":1}'), ["", "", ""]);
  assert.deepEqual(parseSlots('["1","1"]'), ["1", "", ""]);
  assert.deepEqual(parseSlots('[2,"x",null,"4","5"]'), ["2", "x", ""]);
});

test("addToSlots reports added / exists / full", () => {
  let r = addToSlots(["", "", ""], 7);
  assert.deepEqual(r, { slots: ["7", "", ""], result: "added" });
  r = addToSlots(r.slots, "7");
  assert.equal(r.result, "exists");
  const full = ["1", "2", "3"];
  r = addToSlots(full, 4);
  assert.equal(r.result, "full");
  assert.deepEqual(r.slots, ["1", "2", "3"]);
});

test("removeFromSlots clears only that slot", () => {
  assert.deepEqual(removeFromSlots(["1", "2", "3"], 2), ["1", "", "3"]);
  assert.deepEqual(removeFromSlots(["1", "", ""], 9), ["1", "", ""]);
});

test("groupUnits labels groups by plural unit type with a fallback", () => {
  const groups = groupUnits([{ unitType: "Faculty", id: 1 }, { unitType: "Studio", id: 2 }, { id: 3 }, { unitType: "Faculty", id: 4 }, { unitType: "  " }]);
  assert.deepEqual(groups.map(([label]) => label), ["Faculties", "Studios", "Faculties & schools"]);
  assert.equal(groups[0][1].length, 2);
  assert.equal(groups[2][1].length, 2);
  assert.deepEqual(groupUnits([{ unitType: "School" }, { unitType: "Institute" }, { unitType: "Department" }]).map(([l]) => l),
    ["Schools", "Institutes", "Departments"]);
});

test("pruneSlots empties slots whose university no longer exists", () => {
  assert.deepEqual(pruneSlots(["999", "2", "1000"], [1, 2, 3]), ["", "2", ""]);
  const ok = ["1", "", "3"];
  assert.equal(pruneSlots(ok, [1, 2, 3]), ok, "unchanged slots keep identity (no extra re-render)");
});
