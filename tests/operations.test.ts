import assert from "node:assert/strict";
import { test } from "node:test";
import { paymentReminder } from "../src/lib/desk";
import { stockPlan, weeklyUse } from "../src/lib/purchasing";
import { balances, openInvoices } from "../src/lib/receivables";
import { salesLedger } from "../src/lib/sales";
import { CUSTOMERS, DECISIONS, ORDERS } from "../src/lib/seed";
import type { Order } from "../src/lib/types";
import { truckOrders } from "../src/lib/warehouse";

const portalOrder = (status: Order["status"], sku: string, qty: number): Order => ({
  id: "NF-10561", customerId: "bellwood", placedBy: "maya", placedOn: "2026-12-18", status, lines: [{ sku, qty, casePrice: 16 }], total: qty * 16,
});

test("what each customer owes is the sum of their unpaid invoices", () => {
  const owed = balances(ORDERS, []);
  for (const c of CUSTOMERS) assert.equal(owed.get(c.id) ?? 0, c.openInvoices, c.id);
});

test("an invoice is late from the day after its date", () => {
  const late = Object.fromEntries(openInvoices(ORDERS, []).map((i) => [i.id, i.daysLate]));
  assert.equal(late["NF-10391"], 0, "due today");
  assert.equal(late["INV-quarry-2026-12-03"], 1);
  assert.equal(late["INV-fenwick-2026-11-23"], 11);
});

test("a portal order is on the truck list once it is sent, with what the shelf has", () => {
  const find = (status: Order["status"]) => truckOrders([...ORDERS, portalOrder(status, "SW-FC", 12)], []).find((o) => o.id === "NF-10561");
  assert.equal(find("waiting"), undefined);
  assert.deepEqual(find("sent")?.lines, [{ sku: "SW-FC", ordered: 12, available: 7, restockOn: "2027-01-06" }]);
});

test("the pace leaves out a customer who stopped, and a replacement takes over the old item's sales", () => {
  const use = weeklyUse(salesLedger(), DECISIONS);
  assert.equal(use.has("GL-NIT-L"), false, "only Alder bought large gloves");
  assert.equal(use.has("PC-2OZ"), false);
  assert.ok(use.get("PC-2OZ-S2")! > 15);
});

test("only what cannot wait a week is ordered, in full layers, and nothing that is already coming", () => {
  const plan = stockPlan(salesLedger(), DECISIONS, []);
  assert.deepEqual(plan.filter((l) => l.suggested).map((l) => l.sku), ["PC-2OZ-S2", "GL-NIT-M", "CL-BLE", "PT-ROLL", "TL-4045"]);
  for (const l of plan) {
    assert.equal(l.suggested % 5, 0);
    if (l.onTheWay) assert.equal(l.suggested, 0);
  }
});

test("an order placed today leaves fewer days of stock", () => {
  const before = stockPlan(salesLedger(), DECISIONS, []).find((l) => l.sku === "PT-ROLL")!;
  const after = stockPlan(salesLedger([...ORDERS, portalOrder("sent", "PT-ROLL", 20)]), DECISIONS, []).find((l) => l.sku === "PT-ROLL")!;
  assert.equal(after.onHand, before.onHand - 20);
  assert.ok(after.daysLeft < before.daysLeft && after.suggested > before.suggested);
});

test("a reminder asks for the late invoices only", () => {
  const fenwick = openInvoices(ORDERS, []).filter((i) => i.customerId === "fenwick");
  const text = paymentReminder("Fenwick Grill", "Priya Shah", fenwick);
  assert.match(text, /\$2,995 is past its date/);
  assert.doesNotMatch(text, /Dec 8/);
});
