import assert from "node:assert/strict";
import { test } from "node:test";
import { demoErp } from "../src/lib/erp";
import { changeSummary, checkSend, draftFrom, rebuild } from "../src/lib/reorder";
import { CUSTOMERS, ORDERS, USERS } from "../src/lib/seed";

const bellwood = CUSTOMERS[0];
const [maya, daniel, priya] = USERS;
const lastOrder = draftFrom(ORDERS[0]); // Dec 11, $1,476

test("an open discontinued item keeps the order from going out", () => {
  const r = rebuild("bellwood", lastOrder, {}, demoErp);
  assert.equal(r.openChoices, 1);
  assert.deepEqual(checkSend(r, maya, bellwood), { ok: false, reason: "Choose a replacement or leave out the discontinued item first." });
});

test("the Dec 11 order with Series 2 cups costs $1,525 today and needs approval", () => {
  const r = rebuild("bellwood", lastOrder, { "PC-2OZ": "PC-2OZ-S2" }, demoErp);
  assert.equal(r.total, 1525);
  assert.equal(changeSummary(r), "3 prices up, 1 down, 1 item replaced");
  assert.deepEqual(checkSend(r, maya, bellwood), { ok: true, needsApproval: true });
  assert.deepEqual(checkSend(r, daniel, bellwood), { ok: true, needsApproval: false });
});

test("leaving the cups out brings it under the buyer's limit", () => {
  const r = rebuild("bellwood", lastOrder, { "PC-2OZ": null }, demoErp);
  assert.equal(r.total, 1255);
  assert.equal(r.dropped[0].sku, "PC-2OZ");
  assert.deepEqual(checkSend(r, maya, bellwood), { ok: true, needsApproval: false });
});

test("short stock splits a line into what ships now and what follows", () => {
  const wipes = rebuild("bellwood", [{ sku: "SW-FC", qty: 12, lastPrice: 15 }], {}, demoErp).lines[0];
  assert.equal(wipes.shipsNow, 7);
  assert.equal(wipes.backordered, 5);
  assert.equal(wipes.restockOn, "2027-01-06");
  assert.equal(wipes.priceChange, 1);
});

test("contract prices win over list prices", () => {
  assert.equal(demoErp.casePrice("bellwood", "TL-4045"), 35);
  assert.equal(demoErp.casePrice("harbor", "TL-4045"), 37);
});

test("reps cannot place orders and the credit limit holds", () => {
  const r = rebuild("bellwood", [{ sku: "PT-ROLL", qty: 2 }], {}, demoErp);
  assert.equal(checkSend(r, priya, bellwood).ok, false);
  const big = rebuild("bellwood", [{ sku: "CL-QUAT", qty: 90 }], {}, demoErp); // $5,580 on top of $2,960 open
  assert.deepEqual(checkSend(big, daniel, bellwood), { ok: false, reason: "This order goes over the credit limit. Call your rep." });
});
