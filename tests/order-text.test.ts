import assert from "node:assert/strict";
import { test } from "node:test";
import { cartChanges, RECORDED_CART, toDraft } from "../src/lib/order-text";
import { draftFrom } from "../src/lib/reorder";
import { ORDERS } from "../src/lib/seed";

const last = ORDERS[0];

test("the sample message becomes the right changes", () => {
  const { draft, unknown } = toDraft(RECORDED_CART, last);
  assert.deepEqual(unknown, []);
  assert.deepEqual(cartChanges(draftFrom(last), draft), [
    "Nitrile gloves, medium: 8 → 10 cases",
    "Bleach, unscented: left out",
    "Nitrile gloves, large: 2 cases, new",
  ]);
});

test("made-up SKUs are dropped and last prices carried over", () => {
  const { draft, unknown } = toDraft({ lines: [{ sku: "SP-BLUE", qty: 1 }, { sku: "GL-NIT-M", qty: 9 }], questions: [] }, last);
  assert.deepEqual(unknown, ["SP-BLUE"]);
  assert.deepEqual(draft, [{ sku: "GL-NIT-M", qty: 9, lastPrice: 30 }]);
});
