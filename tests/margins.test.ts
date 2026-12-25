import assert from "node:assert/strict";
import { test } from "node:test";
import { orderMargin } from "../src/lib/margins";
import { pricedOrders, type PricedOrder, type SaleLine } from "../src/lib/sales";

const line = (sku: string, qty: number, casePrice: number, caseCost: number, listPrice = casePrice): SaleLine => ({ sku, qty, casePrice, caseCost, listPrice });
const order = (...lines: SaleLine[]): PricedOrder => ({ id: "T-1", customerId: "a", on: "2026-12-01", status: "sent", lines });

/** The order again with one line at another price. */
const reprice = (o: PricedOrder, sku: string, casePrice: number): PricedOrder => ({ ...o, lines: o.lines.map((l) => (l.sku === sku ? { ...l, casePrice } : l)) });

test("price, cost, discount and margin per line and per order", () => {
  const m = orderMargin(order(line("A", 10, 30, 24, 32), line("B", 2, 50, 40)), 0.15);
  assert.deepEqual([m.lines[0].revenue, m.lines[0].cost, m.lines[0].discount, m.lines[0].margin, m.lines[0].marginShare], [300, 240, 20, 60, 0.2]);
  assert.deepEqual([m.revenue, m.cost, m.discount, m.margin, m.marginShare], [400, 320, 20, 80, 0.2]);
  assert.equal(m.belowFloor, false);
  assert.equal(m.cause, null);
});

test("exactly at the floor is allowed; a cent under is not", () => {
  assert.equal(orderMargin(order(line("A", 1, 20, 17)), 0.15).belowFloor, false);
  assert.equal(orderMargin(order(line("A", 1, 19.99, 17)), 0.15).belowFloor, true);
});

test("the cause is the line that falls short by most money, and its new price repairs the order to the cent", () => {
  const o = order(line("A", 10, 26, 24, 32), line("B", 1, 41, 40, 54), line("C", 2, 42, 32));
  const m = orderMargin(o, 0.15);
  assert.equal(m.belowFloor, true);
  assert.equal(m.cause?.sku, "A");
  const { priceNeeded, aboveList } = m.cause!;
  assert.equal(aboveList, false);
  assert.equal(orderMargin(reprice(o, "A", priceNeeded), 0.15).belowFloor, false);
  assert.equal(orderMargin(reprice(o, "A", (Math.round(priceNeeded * 100) - 1) / 100), 0.15).belowFloor, true);
});

test("when one line cannot repair the order below its list price, that is said, and floor prices on every line do", () => {
  const o = order(line("A", 1, 26, 24, 32), line("B", 10, 33, 33, 42), line("C", 10, 28, 28, 37));
  const m = orderMargin(o, 0.15);
  assert.equal(m.cause?.aboveList, true);
  const repaired = { ...o, lines: m.lines.map((l) => ({ ...l, casePrice: Math.max(l.casePrice, l.floorPrice) })) };
  assert.equal(orderMargin(repaired, 0.15).belowFloor, false);
});

test("a thin line is flagged even when the order as a whole is fine", () => {
  const m = orderMargin(order(line("A", 1, 25, 24), line("B", 10, 50, 30)), 0.15);
  assert.equal(m.belowFloor, false);
  assert.deepEqual(m.lines.map((l) => l.belowFloor), [true, false]);
  assert.equal(m.lines[0].floorPrice, 28.24);
});

test("free goods, credits and empty orders give no percentage instead of a division by zero", () => {
  const free = orderMargin(order(line("A", 2, 0, 24, 32)), 0.15);
  assert.equal(free.marginShare, null);
  assert.equal(free.margin, -48);
  assert.equal(free.belowFloor, true);
  assert.equal(free.cause?.priceNeeded, 28.24);

  const credit = orderMargin(order(line("A", -2, 30, 24, 32)), 0.15);
  assert.equal(credit.belowFloor, false);
  assert.equal(credit.marginShare, null);

  const empty = orderMargin(order(), 0.15);
  assert.deepEqual([empty.marginShare, empty.belowFloor, empty.cause], [null, false, null]);
});

test("cents add up without drift", () => {
  assert.equal(orderMargin(order(line("A", 1, 0.1, 0), line("B", 1, 0.2, 0)), 0).revenue, 0.3);
});

test("the demo's thin orders are all Fenwick's, and no price is above list", () => {
  const margins = pricedOrders().map((o) => orderMargin(o, 0.15));
  const thin = margins.filter((m) => m.belowFloor);
  assert.ok(thin.length > 0);
  assert.deepEqual(new Set(thin.map((m) => m.customerId)), new Set(["fenwick"]));
  for (const m of thin) assert.ok(m.cause, `${m.id} has no cause`);
  for (const l of margins.flatMap((m) => m.lines)) assert.ok(l.discount >= 0, `${l.sku} is sold above list`);
});
