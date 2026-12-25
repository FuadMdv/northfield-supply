import { addDays, days, MIN_ORDERS, quantile, rhythm } from "./accounts";
import { product } from "./catalog";
import type { Invoice } from "./sales";

// When a customer will need an item again, and how much. The date comes from the usual gap between
// their own orders of that item, the quantity from the usual number of cases. Both come as a range.

export type Purchase = { on: string; qty: number };

type Item = {
  customerId: string;
  sku: string;
  /** The next order needs a replacement for this item. */
  discontinued: boolean;
  /** The orders the numbers come from, oldest first. */
  past: Purchase[];
  /** The discontinued item this one took over from; its orders are part of `past`. */
  replaced?: string;
};

export type ReorderForecast = Item & (
  | {
      status: "forecast";
      everyDays: number;
      nextOn: string;
      earliestOn: string;
      latestOn: string;
      /** Days past the expected date; 0 or less means it is not due yet. */
      daysLate: number;
      qty: number;
      qtyLow: number;
      qtyHigh: number;
    }
  | { status: "stopped"; everyDays: number; lastOn: string; daysSinceLast: number }
  | { status: "not enough orders"; ordersNeeded: number }
);

/** Older purchases are left out, so a habit the customer has dropped stops counting. */
const RECENT_PURCHASES = 12;

export function forecastItem(customerId: string, sku: string, purchases: Purchase[], today: string): ReorderForecast {
  // Orders on one day are one purchase; returned cases are not a purchase.
  const byDay = new Map<string, number>();
  for (const p of purchases) if (p.qty > 0 && p.on <= today) byDay.set(p.on, (byDay.get(p.on) ?? 0) + p.qty);
  const past = [...byDay].map(([on, qty]) => ({ on, qty })).sort((a, b) => a.on.localeCompare(b.on)).slice(-RECENT_PURCHASES);

  const item: Item = { customerId, sku, discontinued: product(sku).discontinued === true, past };
  const usual = rhythm(past.map((p) => p.on));
  if (!usual) return { ...item, status: "not enough orders", ordersNeeded: MIN_ORDERS };

  const { everyDays, shortGap, longGap, lastOn } = usual;
  const daysSinceLast = days(lastOn, today);
  if (daysSinceLast >= usual.quietAfterDays) return { ...item, status: "stopped", everyDays, lastOn, daysSinceLast };

  const cases = past.map((p) => p.qty);
  return {
    ...item,
    status: "forecast",
    everyDays,
    nextOn: addDays(lastOn, everyDays),
    // Even a steady customer can order a day early or late.
    earliestOn: addDays(lastOn, Math.max(1, Math.min(shortGap, everyDays - 1))),
    latestOn: addDays(lastOn, Math.max(longGap, everyDays + 1)),
    daysLate: daysSinceLast - everyDays,
    qty: Math.round(quantile(cases, 0.5)),
    qtyLow: Math.floor(quantile(cases, 0.25)),
    qtyHigh: Math.ceil(quantile(cases, 0.75)),
  };
}

const STATUS_ORDER: ReorderForecast["status"][] = ["forecast", "stopped", "not enough orders"];
const byStatusThenDate = (a: ReorderForecast, b: ReorderForecast) =>
  STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)
  || (a.status === "forecast" && b.status === "forecast" ? a.nextOn.localeCompare(b.nextOn) : 0);

type SkuPurchase = Purchase & { sku: string };

/** For each discontinued item, the same kind and size the customer has bought since instead of it. */
function replacements(purchases: SkuPurchase[]): Map<string, string> {
  const boughtOn = (sku: string) => purchases.filter((p) => p.sku === sku).map((p) => p.on).sort();
  const skus = [...new Set(purchases.map((p) => p.sku))];
  const found = new Map<string, string>();
  for (const old of skus.map(product).filter((p) => p.discontinued)) {
    const lastOn = boughtOn(old.sku).at(-1)!;
    const next = skus.map(product).find((p) => !p.discontinued && p.kind === old.kind && p.size === old.size && boughtOn(p.sku)[0] > lastOn);
    if (next) found.set(old.sku, next.sku);
  }
  return found;
}

/** One customer's items. A replacement carries on the history of the item it stands in for. */
function customerForecasts(customerId: string, purchases: SkuPurchase[], today: string): ReorderForecast[] {
  const replacedBy = replacements(purchases);
  const skus = [...new Set(purchases.map((p) => p.sku))].filter((sku) => !replacedBy.has(sku));
  return skus.map((sku) => {
    const forecast = forecastItem(customerId, sku, purchases.filter((p) => (replacedBy.get(p.sku) ?? p.sku) === sku), today);
    const replaced = [...replacedBy].find(([, next]) => next === sku)?.[0];
    return replaced ? { ...forecast, replaced } : forecast;
  });
}

/** Every item these customers have bought, the next one due first. */
export function reorderForecasts(customerIds: string[], ledger: Invoice[], today: string): ReorderForecast[] {
  return customerIds
    .flatMap((customerId) => {
      const purchases = ledger
        .filter((invoice) => invoice.customerId === customerId && invoice.on <= today)
        .flatMap(({ on, lines }) => lines.map(({ sku, qty }) => ({ sku, on, qty })));
      return customerForecasts(customerId, purchases, today);
    })
    .sort(byStatusThenDate);
}
