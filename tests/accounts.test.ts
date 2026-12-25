import assert from "node:assert/strict";
import { test } from "node:test";
import { accountHealth, expectedThisWeek, lapsedCustomers, MARGIN_FLOOR } from "../src/lib/accounts";
import { SALES_AS_OF, salesLedger, spending, type Sale } from "../src/lib/sales";
import { CUSTOMERS, ORDERS } from "../src/lib/seed";

const weekly = (...dates: string[]): Sale[] => dates.map((on) => ({ customerId: "a", on, revenue: 100, cost: 80 }));
const three = weekly("2026-11-01", "2026-11-08", "2026-11-15");

test("the next order is due one usual gap after the last", () => {
  const a = accountHealth("a", three, "2026-11-20")!;
  assert.equal(a.everyDays, 7);
  assert.equal(a.nextOn, "2026-11-22");
  assert.equal(a.daysLate, -2);
  assert.equal(a.margin, 0.2);
});

test("an account turns late after two days of grace and quiet after two missed orders", () => {
  const stateOn = (today: string) => accountHealth("a", three, today)!.state;
  assert.equal(stateOn("2026-11-24"), "on time");
  assert.equal(stateOn("2026-11-25"), "late");
  assert.equal(stateOn("2026-12-05"), "late");
  assert.equal(stateOn("2026-12-06"), "quiet");
});

test("one long gap does not change the rhythm, and two orders are too few to show one", () => {
  assert.equal(accountHealth("a", weekly("2026-10-01", "2026-10-08", "2026-10-15", "2026-11-15", "2026-11-22"), "2026-11-23")!.everyDays, 7);
  assert.equal(accountHealth("a", weekly("2026-11-01", "2026-11-08"), "2026-11-09"), undefined);
});

test("every missed order is listed, and before that only the next one", () => {
  const expectedOn = (today: string) => accountHealth("a", three, today)!.expected;
  assert.deepEqual(expectedOn("2026-11-20"), ["2026-11-22"]);
  assert.deepEqual(expectedOn("2026-12-06"), ["2026-11-22", "2026-11-29", "2026-12-06"]);
  assert.deepEqual(accountHealth("a", three, "2026-11-20")!.orders.map((o) => o.on), ["2026-11-01", "2026-11-08", "2026-11-15"]);
});

test("accounts gone quiet are left out of the forecast", () => {
  const active = accountHealth("a", three, "2026-11-20")!;
  const quiet = accountHealth("a", three, "2026-12-20")!;
  assert.equal(expectedThisWeek([active, quiet]), 100);
});

test("the demo ledger has one quiet, one late and one low-margin account, and matches Bellwood's orders", () => {
  const ledger = salesLedger();
  const health = (id: string) => accountHealth(id, ledger, SALES_AS_OF)!;
  assert.equal(health("alder").state, "quiet");
  assert.equal(health("quarry").state, "late");
  assert.ok(health("fenwick").margin < MARGIN_FLOOR);
  assert.equal(ledger.filter((s) => s.customerId === "bellwood" && s.on >= "2026-11-20").reduce((sum, s) => sum + s.revenue, 0), ORDERS.reduce((sum, o) => sum + o.total, 0));
});

test("a customer with long and short gaps is given twice the longer one before it counts as gone", () => {
  const uneven = weekly("2026-07-01", "2026-07-08", "2026-08-07", "2026-08-14", "2026-09-13", "2026-09-20", "2026-10-20");
  assert.equal(accountHealth("a", uneven, "2026-12-18")!.state, "late");
  assert.equal(accountHealth("a", uneven, "2026-12-19")!.state, "quiet");
});

test("same-day orders are one visit, and a return lowers the sales without counting as an order", () => {
  const sales = [...three, { customerId: "a", on: "2026-11-15", revenue: 50, cost: 40 }, { customerId: "a", on: "2026-11-17", revenue: -50, cost: -40 }];
  const a = accountHealth("a", sales, "2026-11-20")!;
  assert.deepEqual([a.everyDays, a.lastOn, a.averageOrder], [7, "2026-11-15", 100]);
  assert.equal(a.orders.at(-1)!.revenue, 150);
  assert.equal(accountHealth("a", weekly("2026-11-01", "2026-11-01", "2026-11-01"), "2026-11-20"), undefined);
});

test("a lapsed customer comes with the last order, the usual gap, how late it is and a year of sales", () => {
  const health = (today: string) => [accountHealth("a", three, today)!];
  assert.deepEqual(lapsedCustomers(health("2026-12-05")), []);
  assert.deepEqual(lapsedCustomers(health("2026-12-06")), [{
    customerId: "a", lastOn: "2026-11-15", lastOrder: 100, everyDays: 7, daysSinceLast: 21, daysLate: 14, quietAfterDays: 21,
    missedOrders: 3, yearlySalesAtRisk: 5214, basedOn: { orders: 3, from: "2026-11-01", to: "2026-11-15" },
  }]);
});

test("the invoice lines add up to the totals the ledger had before it had lines", () => {
  const totals = (id: string) => salesLedger([]).filter((s) => s.customerId === id).reduce(([revenue, cost], s) => [revenue + s.revenue, cost + s.cost], [0, 0]);
  assert.deepEqual(Object.fromEntries(CUSTOMERS.map((c) => [c.id, totals(c.id)])), {
    bellwood: [10262, 8005], harbor: [7770, 6139], fenwick: [17975, 15771], millstreet: [5150, 4027], quarry: [3915, 3062], alder: [5095, 3942],
  });
});

test("a customer sees what it spent, never what the goods cost Northfield", () => {
  const weeks = spending("bellwood");
  assert.ok(weeks.length > 0);
  for (const week of weeks) assert.deepEqual(Object.keys(week), ["on", "total"]);
  assert.deepEqual(weeks.map((w) => w.on), weeks.map((w) => w.on).toSorted());
});
