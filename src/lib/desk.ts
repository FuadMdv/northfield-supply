import { addDays, days, type AccountHealth, type LapsedCustomer } from "./accounts";
import { product } from "./catalog";
import type { ReorderForecast } from "./forecast";
import { shortDate, usd } from "./format";
import type { OpenInvoice } from "./receivables";
import type { Offer } from "./substitutes";

// The rep's morning: orders by week with the coming ones, who is behind each week, and a message
// ready for each customer. Everything is worked out from past orders; nothing is sent from here.

export type WeekEntry = {
  customerId: string;
  /** The day of the order, or the day it was or is expected. */
  on: string;
  amount: number;
  /** "missed" is an order that did not come from a customer who has stopped buying. */
  state: "ordered" | "due" | "missed";
  daysLate: number;
};

export type SalesWeek = {
  /** Monday. */
  start: string;
  ordered: number;
  expected: number;
  entries: WeekEntry[];
};

const mondayOf = (iso: string) => addDays(iso, -((new Date(iso).getUTCDay() + 6) % 7));

/** An order that is already late can come today at the earliest, and the ones after it move along. */
const delay = (a: AccountHealth) => Math.max(0, a.daysLate);

/** Every coming order of one customer up to a date, one usual gap apart. */
function comingOrders(a: AccountHealth, until: string): (WeekEntry & { plannedFor: string })[] {
  const first = addDays(a.nextOn, delay(a));
  const count = Math.max(0, Math.floor(days(first, until) / a.everyDays) + 1);
  return Array.from({ length: count }, (_, n) => {
    const plannedFor = addDays(first, n * a.everyDays);
    return {
      customerId: a.customerId,
      plannedFor,
      on: n === 0 ? a.nextOn : plannedFor,
      amount: a.averageOrder,
      state: "due",
      daysLate: n === 0 ? delay(a) : 0,
    };
  });
}

/** The next order expected from a customer who is still buying. */
export const nextOrder = (a: AccountHealth): WeekEntry => ({
  customerId: a.customerId, on: a.nextOn, amount: a.averageOrder, state: "due", daysLate: delay(a),
});

/** Past weeks, the current one and the coming ones, oldest first. A customer who has stopped is not expected back. */
export function salesWeeks(accounts: AccountHealth[], asOf: string, weeksBack: number, weeksAhead: number): SalesWeek[] {
  const thisWeek = mondayOf(asOf);
  const lastDay = addDays(thisWeek, weeksAhead * 7 + 6);

  const dated = accounts.flatMap((a) => [
    ...a.orders.map(({ on, revenue }) => ({ day: on, entry: { customerId: a.customerId, on, amount: revenue, state: "ordered", daysLate: 0 } as WeekEntry })),
    ...(a.state === "quiet"
      ? a.expected.map((on) => ({ day: on, entry: { customerId: a.customerId, on, amount: a.averageOrder, state: "missed", daysLate: days(on, asOf) } as WeekEntry }))
      : comingOrders(a, lastDay).map(({ plannedFor, ...entry }) => ({ day: plannedFor, entry: entry as WeekEntry }))),
  ]);

  const rank = { due: 0, missed: 1, ordered: 2 };
  return Array.from({ length: weeksBack + 1 + weeksAhead }, (_, n) => {
    const start = addDays(thisWeek, (n - weeksBack) * 7);
    const entries = dated
      .filter(({ day }) => mondayOf(day) === start)
      .map(({ entry }) => entry)
      .sort((a, b) => rank[a.state] - rank[b.state] || a.on.localeCompare(b.on));
    const total = (state: WeekEntry["state"]) => entries.filter((e) => e.state === state).reduce((sum, e) => sum + e.amount, 0);
    return { start, ordered: total("ordered"), expected: total("due"), entries };
  });
}

export type DueItem = Extract<ReorderForecast, { status: "forecast" }>;

/**
 * The items one expected order should hold: each item belongs to the customer's order nearest to its own date.
 * An item that was due by the last order and was not in it has been dropped, so it is left out.
 */
export function itemsDue(account: AccountHealth, on: string, forecasts: ReorderForecast[]): DueItem[] {
  const planned = on < addDays(account.nextOn, delay(account)) ? addDays(on, delay(account)) : on;
  return forecasts.filter((f): f is DueItem => {
    if (f.customerId !== account.customerId || f.status !== "forecast" || f.nextOn <= account.lastOn) return false;
    const first = addDays(f.nextOn, delay(account));
    const repeats = Math.max(0, Math.round(days(first, planned) / f.everyDays));
    return Math.abs(days(addDays(first, repeats * f.everyDays), planned)) < account.everyDays / 2;
  });
}

/** An item a customer dropped while still ordering, which Northfield no longer sells. */
export type DroppedItem = { sku: string; lastBoughtOn: string };

export function droppedItem(lapsed: LapsedCustomer, forecasts: ReorderForecast[]): DroppedItem | undefined {
  return forecasts
    .filter((f) => f.customerId === lapsed.customerId && f.discontinued)
    .map((f) => ({ sku: f.sku, lastBoughtOn: f.past[f.past.length - 1].on }))
    .find((item) => item.lastBoughtOn < lapsed.lastOn);
}

export const everyWords = (everyDays: number) =>
  everyDays === 7 ? "every week" : everyDays === 14 ? "every two weeks" : `every ${everyDays} days`;

/** "clear portion cups" from "Clear portion cups, 2 oz", for the middle of a sentence. */
export const plainName = (sku: string) => product(sku).name.split(",")[0].toLowerCase();

const cases = (n: number) => `${n} ${n === 1 ? "case" : "cases"}`;
const signature = (repName: string) => `${repName}\nNorthfield Supply`;

/** A reminder with the usual items and cases filled in. */
export function reorderMessage(customer: string, repName: string, entry: WeekEntry, items: DueItem[], asOf: string) {
  const when = entry.daysLate > 0 ? `was due on ${shortDate(entry.on)}` : entry.on === asOf ? "is due today" : `is due on ${shortDate(entry.on)}`;
  const lines = items.map((i) => `- ${product(i.sku).name}: ${cases(i.qty)}${i.discontinued ? " (discontinued, I will suggest a replacement)" : ""}`);
  return [
    `Hi ${customer} team,`,
    `Your usual order ${when}. This is what you normally take:`,
    lines.join("\n"),
    "Tell me what to change and I will get it ready.",
    signature(repName),
  ].join("\n\n");
}

/** Asks for the late invoices; when nothing is late, reminds of the next ones. */
export function paymentReminder(customer: string, repName: string, invoices: OpenInvoice[]) {
  const late = invoices.filter((i) => i.daysLate > 0);
  const asked = late.length ? late : invoices;
  const total = asked.reduce((sum, i) => sum + i.amount, 0);
  return [
    `Hi ${customer} team,`,
    late.length ? `${usd(total)} is past its date:` : `A reminder of what is coming up, ${usd(total)} in all:`,
    asked.map((i) => `- Delivery of ${shortDate(i.on)}: ${usd(i.amount)}, due ${shortDate(i.dueOn)}`).join("\n"),
    late.length ? "Could you tell me when to expect it? If something was wrong with a delivery, let me know and I will fix it." : "If something was wrong with a delivery, let me know and I will fix it.",
    signature(repName),
  ].join("\n\n");
}

/** A note to a customer who stopped buying, with a replacement for the item they had dropped. */
export function winBackMessage(customer: string, repName: string, lapsed: LapsedCustomer, dropped?: DroppedItem, offer?: Offer) {
  const replacement = dropped && offer
    ? `You also stopped taking ${plainName(dropped.sku)} after ${shortDate(dropped.lastBoughtOn)}. We no longer carry them, but there is a replacement: ${offer.product.name}, ${usd(offer.price)} a case. ${offer.reason}`
    : undefined;
  return [
    `Hi ${customer} team,`,
    `Your last order was on ${shortDate(lapsed.lastOn)}, and you used to order ${everyWords(lapsed.everyDays)}. Did we get something wrong?`,
    replacement,
    "Shall I put your usual order together for this week?",
    signature(repName),
  ].filter(Boolean).join("\n\n");
}
