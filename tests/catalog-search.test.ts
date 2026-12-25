import assert from "node:assert/strict";
import { test } from "node:test";
import { product } from "../src/lib/catalog";
import { wordMatches, casesFor, RECORDED_SEARCHES, ruledOut, SAMPLE_REQUESTS, shortlist, toMatches } from "../src/lib/catalog-search";
import { demoErp } from "../src/lib/erp";
import { CUSTOMERS } from "../src/lib/seed";

const [bellwood, harbor] = CUSTOMERS;
const skus = (request: string, customer = harbor) => shortlist(request, customer).list.map((p) => p.sku);

test("everyday words find the catalog's names", () => {
  assert.equal(skus("garbage bags")[0], "TL-4045");
  assert.equal(skus("quart containers for soup")[0], "FS-DELI32");
  assert.deepEqual(skus("paper towels for the dispenser").slice(0, 2), ["PT-ROLL", "PT-ROLL-W"]);
});

test("discontinued items never come back from a search", () => {
  assert.ok(!skus("2 oz portion cups").includes("PC-2OZ"));
  assert.ok(!skus("kraft napkins").includes("NP-KRAFT"));
});

test("what the customer blocks is held back, with the reason", () => {
  const { list, hidden } = shortlist("medium gloves", bellwood); // Bellwood blocks latex
  assert.ok(!list.some((p) => p.sku === "GL-LAT-M"));
  assert.deepEqual(hidden, [{ sku: "GL-LAT-M", name: "Latex gloves, medium", because: "your account never takes latex" }]);
});

test("'no X', 'without X' and 'X-free' rule items out, but 'no rinse' is not rinsing", () => {
  assert.deepEqual(ruledOut("gloves, no latex"), ["latex"]);
  assert.deepEqual(ruledOut("latex-free gloves"), ["latex"]);
  assert.ok(!skus("gloves without latex").includes("GL-LAT-M"));
  assert.ok(skus("sanitize prep tables without rinsing").includes("SW-FC")); // its fact is "no rinse"
});

test("a pick that was not on the shortlist, or was ruled out, is dropped", () => {
  const request = "gloves without latex";
  const { list } = shortlist(request, harbor);
  const { matches, dropped } = toMatches(request, list, {
    picks: [
      { sku: "GL-NIT-M", reason: "Powder free and food safe.", amount: null },
      { sku: "GL-LAT-M", reason: "Cheap.", amount: null },
      { sku: "GL-MADE-UP", reason: "Great value.", amount: null },
    ],
    questions: [],
  }, demoErp);
  assert.deepEqual(matches.map((m) => m.sku), ["GL-NIT-M"]);
  assert.deepEqual(dropped, ["GL-LAT-M", "GL-MADE-UP"]);
});

test("a reason with a number that is not in the facts is rewritten from the facts", () => {
  const request = "food safe gloves";
  const { list } = shortlist(request, harbor);
  const { matches } = toMatches(request, list, { picks: [{ sku: "GL-NIT-M", reason: "Ships in 2 days, 30% thicker.", amount: null }], questions: [] }, demoErp);
  assert.equal(matches[0].reasonBy, "rules");
  assert.equal(matches[0].reason, "Food safe, powder free, blue, in stock.");
});

test("units become whole cases, rounded up", () => {
  const gloves = product("GL-NIT-M"); // 1,000 a case
  assert.equal(casesFor(gloves, { value: 2000, of: "units" }), 2);
  assert.equal(casesFor(gloves, { value: 2500, of: "units" }), 3);
  assert.equal(casesFor(gloves, { value: 4, of: "cases" }), 4);
  assert.equal(casesFor(gloves, null), null);
});

test("the recorded sample answers pass their own checks", () => {
  for (const request of SAMPLE_REQUESTS) {
    const { list } = shortlist(request, bellwood);
    const { matches, dropped } = toMatches(request, list, RECORDED_SEARCHES[request], demoErp);
    assert.deepEqual(dropped, []);
    assert.ok(matches.every((m) => m.reasonBy === "ai"), request);
  }
});

test("offline quantities and semantic matches respect the buyer's restrictions", () => {
  const request = "about 2,000 gloves";
  const { strong } = shortlist(request, bellwood);
  assert.equal(wordMatches(strong, demoErp, request).find(m => m.sku === "GL-NIT-M")?.cases, 2);
  assert.ok(skus("cover leftovers").includes("FS-WRAP18"));
  assert.deepEqual(skus("replacement bicycle pedals"), []);
  const indexed = new Map([["GL-LAT-M", 1], ["GL-NIT-M", 0.9]]);
  assert.deepEqual(shortlist("protect hands", bellwood, indexed).list.map(p => p.sku), ["GL-NIT-M"]);
  assert.deepEqual(shortlist("no latex", harbor, indexed).list.map(p => p.sku), ["GL-NIT-M"]);
});
