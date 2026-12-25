import assert from "node:assert/strict";
import { test } from "node:test";
import { forecastItem, reorderForecasts, type Purchase } from "../src/lib/forecast";
import { SALES_AS_OF, salesLedger } from "../src/lib/sales";
import { ORDERS } from "../src/lib/seed";

const gloves = (purchases: Purchase[], today: string) => forecastItem("a", "GL-NIT-M", purchases, today);
const buy = (on: string, qty: number): Purchase => ({ on, qty });

test("the next date and quantity are the usual gap and the usual cases, with a range around them", () => {
  const past = [buy("2026-11-01", 4), buy("2026-11-08", 6), buy("2026-11-15", 5), buy("2026-11-25", 9)];
  const f = gloves(past, "2026-11-28");
  assert.ok(f.status === "forecast");
  assert.deepEqual([f.everyDays, f.nextOn, f.earliestOn, f.latestOn], [7, "2026-12-02", "2026-12-01", "2026-12-04"]);
  assert.deepEqual([f.qty, f.qtyLow, f.qtyHigh], [6, 4, 7]);
  assert.equal(f.daysLate, -4);
  assert.deepEqual(f.past, past);
});

test("a perfectly steady buyer still gets a day either side", () => {
  const f = gloves([buy("2026-11-01", 4), buy("2026-11-02", 4), buy("2026-11-03", 4)], "2026-11-03");
  assert.ok(f.status === "forecast");
  assert.deepEqual([f.earliestOn, f.nextOn, f.latestOn], ["2026-11-04", "2026-11-04", "2026-11-05"]);
});

test("fewer than three order days is not enough, and same-day orders are one purchase", () => {
  const f = gloves([buy("2026-11-01", 4), buy("2026-11-01", 2), buy("2026-11-08", 5)], "2026-11-10");
  assert.equal(f.status, "not enough orders");
  assert.deepEqual(f.past, [buy("2026-11-01", 6), buy("2026-11-08", 5)]);
  assert.equal(gloves([], "2026-11-10").status, "not enough orders");
});

test("returns and later dates are not purchases", () => {
  const f = gloves([buy("2026-11-01", 4), buy("2026-11-08", 4), buy("2026-11-10", -4), buy("2026-11-15", 4), buy("2026-12-01", 9)], "2026-11-16");
  assert.deepEqual(f.past.map((p) => p.on), ["2026-11-01", "2026-11-08", "2026-11-15"]);
});

test("an item not bought for three usual gaps is stopped, not forecast in the past", () => {
  const past = [buy("2026-11-01", 4), buy("2026-11-08", 4), buy("2026-11-15", 4)];
  assert.equal(gloves(past, "2026-12-05").status, "forecast");
  const f = gloves(past, "2026-12-06");
  assert.ok(f.status === "stopped");
  assert.equal(f.daysSinceLast, 21);
});

test("gaps count calendar days across the end of daylight saving time", () => {
  const f = gloves([buy("2026-10-25", 1), buy("2026-11-01", 1), buy("2026-11-08", 1)], "2026-11-08");
  assert.ok(f.status === "forecast");
  assert.equal(f.nextOn, "2026-11-15");
});

test("waiting and declined orders do not count as purchases", () => {
  const extra = (status: "waiting" | "declined" | "sent") => ({ ...ORDERS[0], id: "NF-1", placedOn: "2026-12-18", status });
  const lastGloves = (status: "waiting" | "declined" | "sent") =>
    reorderForecasts(["bellwood"], salesLedger([...ORDERS, extra(status)]), SALES_AS_OF).find((f) => f.sku === "GL-NIT-M")!.past.at(-1)!.on;
  assert.equal(lastGloves("waiting"), "2026-12-11");
  assert.equal(lastGloves("declined"), "2026-12-11");
  assert.equal(lastGloves("sent"), "2026-12-18");
});

test("a replacement carries on the history of the discontinued item, so the old one is not called late", () => {
  const harbor = reorderForecasts(["harbor", "bellwood"], salesLedger(), SALES_AS_OF).filter((f) => f.customerId === "harbor");
  assert.equal(harbor.find((f) => f.sku === "PC-2OZ"), undefined);
  const cups = harbor.find((f) => f.sku === "PC-2OZ-S2")!;
  assert.ok(cups.status === "forecast");
  assert.deepEqual([cups.replaced, cups.past.length, cups.nextOn, cups.discontinued], ["PC-2OZ", 12, "2026-12-23", false]);
});

test("a discontinued item with no replacement yet keeps its forecast and is marked", () => {
  const cups = reorderForecasts(["bellwood"], salesLedger(), SALES_AS_OF).find((f) => f.sku === "PC-2OZ")!;
  assert.deepEqual([cups.status, cups.discontinued, cups.replaced], ["forecast", true, undefined]);
});

test("the demo has all three outcomes, the next due first, and only the customers asked for", () => {
  const all = reorderForecasts(["bellwood", "alder"], salesLedger(), SALES_AS_OF);
  assert.deepEqual(new Set(all.map((f) => f.customerId)), new Set(["bellwood", "alder"]));
  assert.ok(all.filter((f) => f.customerId === "alder").every((f) => f.status !== "forecast"));
  const due = all.flatMap((f) => (f.status === "forecast" ? [f.nextOn] : []));
  assert.deepEqual(due, due.toSorted());
  const detergent = all.find((f) => f.customerId === "bellwood" && f.sku === "CL-DISH")!;
  assert.ok(detergent.status === "forecast");
  assert.equal(detergent.everyDays, 14);
});
