import { isStaff } from "./access";
import { product } from "./catalog";
import type { Erp } from "./erp";
import type { Customer, Order, Product, User } from "./types";

// "Repeat last order", done properly: the old cart is rebuilt against today's prices and stock,
// and every difference is spelled out before the buyer sends it.

/** A line of the cart being prepared. lastPrice is what the customer paid last time, if they bought it. */
export type DraftLine = { sku: string; qty: number; lastPrice?: number };

/** For a discontinued item: the replacement SKU the buyer accepted, or null to leave it out. */
export type Choices = Record<string, string | null>;

export type RebuiltLine = {
  sku: string;
  product: Product;
  qty: number;
  lastPrice?: number;
  price: number;
  /** Today's case price minus last time's; 0 for new lines. */
  priceChange: number;
  shipsNow: number;
  backordered: number;
  restockOn?: string;
  /** Discontinued and the buyer has not chosen yet: the order cannot go out. */
  needsChoice: boolean;
  /** Set when this line stands in for a discontinued item. */
  replaces?: Product;
  total: number;
};

export type Rebuilt = {
  lines: RebuiltLine[];
  dropped: Product[];
  total: number;
  shipsNowTotal: number;
  pricesUp: number;
  pricesDown: number;
  replaced: number;
  backorderedCases: number;
  openChoices: number;
};

export const draftFrom = (order: Order): DraftLine[] => order.lines.map((l) => ({ sku: l.sku, qty: l.qty, lastPrice: l.casePrice }));

export function rebuild(customerId: string, draft: DraftLine[], choices: Choices, erp: Erp): Rebuilt {
  const lines: RebuiltLine[] = [];
  const dropped: Product[] = [];

  for (const line of draft) {
    if (line.qty <= 0) continue;
    const original = product(line.sku);
    let item = original;
    if (original.discontinued) {
      const choice = choices[original.sku];
      if (choice === null) {
        dropped.push(original);
        continue;
      }
      if (choice) item = product(choice);
    }
    const needsChoice = item.discontinued === true;
    const price = needsChoice ? 0 : erp.casePrice(customerId, item.sku);
    const stock = erp.stock(item.sku);
    const shipsNow = needsChoice ? 0 : Math.min(line.qty, stock.onHand);
    lines.push({
      sku: item.sku,
      product: item,
      qty: line.qty,
      lastPrice: line.lastPrice,
      price,
      priceChange: line.lastPrice === undefined || needsChoice ? 0 : price - line.lastPrice,
      shipsNow,
      backordered: needsChoice ? 0 : line.qty - shipsNow,
      restockOn: line.qty > shipsNow ? stock.restockOn : undefined,
      needsChoice,
      replaces: item === original ? undefined : original,
      total: line.qty * price,
    });
  }

  const sum = (pick: (l: RebuiltLine) => number) => lines.reduce((s, l) => s + pick(l), 0);
  const kept = lines.filter((l) => !l.replaces);
  return {
    lines,
    dropped,
    total: sum((l) => l.total),
    shipsNowTotal: sum((l) => l.shipsNow * l.price),
    pricesUp: kept.filter((l) => l.priceChange > 0).length,
    pricesDown: kept.filter((l) => l.priceChange < 0).length,
    replaced: lines.filter((l) => l.replaces).length,
    backorderedCases: sum((l) => l.backordered),
    openChoices: lines.filter((l) => l.needsChoice).length,
  };
}

/** "3 prices up, 1 down, 1 item replaced" */
export function changeSummary(r: Rebuilt): string {
  const parts = [
    r.pricesUp && `${r.pricesUp} ${r.pricesUp === 1 ? "price" : "prices"} up`,
    r.pricesDown && `${r.pricesDown} down`,
    r.replaced && `${r.replaced} ${r.replaced === 1 ? "item" : "items"} replaced`,
    r.dropped.length && `${r.dropped.length} left out`,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "no changes";
}

export type SendCheck =
  | { ok: true; needsApproval: boolean }
  | { ok: false; reason: string };

/** Can this user send this order? The server runs the same check before it accepts one. */
export function checkSend(r: Rebuilt, user: User, customer: Customer): SendCheck {
  if (isStaff(user)) return { ok: false, reason: "Northfield staff can view orders but not place them." };
  if (r.lines.length === 0) return { ok: false, reason: "The order is empty." };
  if (r.openChoices > 0) return { ok: false, reason: "Choose a replacement or leave out the discontinued item first." };
  if (customer.openInvoices + r.total > customer.creditLimit) return { ok: false, reason: "This order goes over the credit limit. Call your rep." };
  const needsApproval = user.role === "buyer" && r.total > (user.orderLimit ?? 0);
  return { ok: true, needsApproval };
}
