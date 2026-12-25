import assert from "node:assert/strict";
import { test } from "node:test";
import { product } from "../src/lib/catalog";
import { demoErp } from "../src/lib/erp";
import { CUSTOMERS } from "../src/lib/seed";
import { candidates, RECORDED_RANKINGS, toOffers } from "../src/lib/substitutes";

const [bellwood, , fenwick] = CUSTOMERS;
const cups = product("PC-2OZ");

test("only same kind, same size and a similar pack can stand in", () => {
  const skus = candidates(cups, bellwood, demoErp).map((c) => c.product.sku);
  assert.deepEqual(skus, ["PC-2OZ-S2", "PC-2OZ-BLK", "PC-2OZ-CMP"]); // 3.25 oz cups and lids are out
});

test("what the customer blocked is never offered", () => {
  const skus = candidates(cups, fenwick, demoErp).map((c) => c.product.sku); // Fenwick blocks compostable
  assert.ok(!skus.includes("PC-2OZ-CMP"));
  const gloves = candidates(product("GL-NIT-M"), bellwood, demoErp).map((c) => c.product.sku); // Bellwood blocks latex
  assert.deepEqual(gloves, ["GL-VIN-M"]);
});

test("the model's order is kept, made-up SKUs are dropped, skipped ones go last", () => {
  const list = candidates(cups, bellwood, demoErp);
  const { offers, invented } = toOffers(cups, 42, list, {
    picks: [
      { sku: "PC-2OZ-BLK", reason: "Same lids, black." },
      { sku: "PC-9OZ", reason: "Bigger." },
    ],
  });
  assert.deepEqual(invented, ["PC-9OZ"]);
  assert.deepEqual(offers.map((o) => o.product.sku), ["PC-2OZ-BLK", "PC-2OZ-S2", "PC-2OZ-CMP"]);
  assert.equal(offers[1].reasonBy, "rules");
});

test("a reason with a fact that is not in the candidate line is replaced", () => {
  const list = candidates(cups, bellwood, demoErp);
  const { offers } = toOffers(cups, 42, list, { picks: [{ sku: "PC-2OZ-S2", reason: "Ships Monday and holds 3,000 cups." }] });
  assert.equal(offers[0].reasonBy, "rules");
  assert.match(offers[0].reason, /^Same 2 oz size/);
});

test("recorded reasons pass the check, and unit prices are compared per cup", () => {
  const { offers } = toOffers(cups, 42, candidates(cups, bellwood, demoErp), RECORDED_RANKINGS["PC-2OZ"]);
  assert.ok(offers.every((o) => o.reasonBy === "ai"));
  assert.equal(offers[0].unitChange, 0.07); // $45 vs $42 for the same 2,500 cups
  assert.equal(offers[2].unitChange, 0.73); // $58 for 2,000 cups
});
