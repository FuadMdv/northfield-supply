import assert from "node:assert/strict";
import { test } from "node:test";
import { accountHealth, lapsedCustomers, type AccountHealth } from "../src/lib/accounts";
import { droppedItem, itemsDue, nextOrder, reorderMessage, salesWeeks, winBackMessage } from "../src/lib/desk";
import { reorderForecasts } from "../src/lib/forecast";
import { SALES_AS_OF, salesLedger } from "../src/lib/sales";
import { CUSTOMERS } from "../src/lib/seed";

const ledger = salesLedger();
const accounts = CUSTOMERS.map((c) => accountHealth(c.id, ledger, SALES_AS_OF)!);
const account = (id: string) => accounts.find((a) => a.customerId === id)!;
const forecasts = reorderForecasts(CUSTOMERS.map((c) => c.id), ledger, SALES_AS_OF);
const weeks = salesWeeks(accounts, SALES_AS_OF, 11, 3);
const week = (start: string) => weeks.find((w) => w.start === start)!;
const names = (start: string, state: string) => week(start).entries.filter((e) => e.state === state).map((e) => e.customerId);

test("weeks start on Monday and past ones add up to the whole ledger", () => {
  assert.equal(weeks[0].start, "2026-09-28");
  assert.equal(weeks.length, 15);
  assert.equal(weeks.reduce((sum, w) => sum + w.ordered, 0), ledger.reduce((sum, s) => sum + s.revenue, 0));
});

test("this week holds what came in, who is still due with the late one first, and who stopped", () => {
  assert.equal(week("2026-12-14").ordered, 2300);
  assert.deepEqual(names("2026-12-14", "due"), ["quarry", "bellwood"]);
  assert.deepEqual(names("2026-12-14", "missed"), ["alder"]);
  assert.equal(Math.round(week("2026-12-14").expected), 2025);
});

test("a late order moves the ones after it, and a customer who stopped is not expected back", () => {
  assert.deepEqual(names("2026-12-21", "due"), ["fenwick", "harbor", "bellwood", "millstreet"]);
  assert.deepEqual(week("2026-12-28").entries.find((e) => e.customerId === "quarry")?.on, "2026-12-28");
  assert.ok(weeks.slice(12).every((w) => w.entries.every((e) => e.customerId !== "alder")));
});

test("a customer's next order is the one the week shows", () => {
  assert.deepEqual(nextOrder(account("quarry")), week("2026-12-14").entries.find((e) => e.customerId === "quarry"));
});

const skus = (id: string, on: string) => itemsDue(account(id), on, forecasts).map((i) => i.sku);

test("Bellwood's order for Dec 18 has 8 cases of gloves; detergent waits for the week after", () => {
  const due = itemsDue(account("bellwood"), "2026-12-18", forecasts);
  assert.equal(due.find((i) => i.sku === "GL-NIT-M")?.qty, 8);
  assert.ok(!skus("bellwood", "2026-12-18").includes("CL-DISH"));
  assert.ok(skus("bellwood", "2026-12-25").includes("CL-DISH"));
});

test("an item is in one order only, and one the customer has dropped is in none", () => {
  assert.ok(skus("fenwick", "2026-12-21").includes("CL-DISH"));
  assert.ok(!skus("fenwick", "2026-12-28").includes("CL-DISH"));
  assert.ok(!skus("millstreet", "2026-12-26").includes("PC-2OZ"));
  assert.ok(skus("quarry", "2026-12-13").includes("GL-VIN-M"));
  assert.ok(skus("quarry", "2026-12-28").includes("CL-QUAT"));
});

test("Alder dropped the cups before it stopped, and the message says so with their own dates", () => {
  const [alder] = lapsedCustomers(accounts);
  const dropped = droppedItem(alder, forecasts);
  assert.deepEqual(dropped, { sku: "PC-2OZ", lastBoughtOn: "2026-10-19" });
  const message = winBackMessage("Alder Street Diner", "Priya Shah", alder, dropped);
  assert.match(message, /last order was on Nov 2, and you used to order every week/);
  assert.doesNotMatch(message, /replacement/);
});

test("a reminder lists the usual cases and says when the order was due", () => {
  const entry = week("2026-12-14").entries.find((e) => e.customerId === "quarry")!;
  const message = reorderMessage("Quarry Road Canteen", "Priya Shah", entry, itemsDue(account("quarry") as AccountHealth, entry.on, forecasts), SALES_AS_OF);
  assert.match(message, /was due on Dec 13/);
  assert.match(message, /- Vinyl gloves, medium: 4 cases/);
});
