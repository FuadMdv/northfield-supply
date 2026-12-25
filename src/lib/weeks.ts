import { product } from "./catalog";
import type { RebuiltLine } from "./reorder";
import type { Order, OrderLine, Product } from "./types";

// The Overview board: every item the customer buys, week by week, with this Friday at the end.

/** One item in this Friday's order. `late` is the part of `qty` that will not arrive on Friday. */
export type FridayLine = { qty: number; price: number; late: number; restockOn?: string; needsChoice: boolean; standIn?: Product };

export type ItemWeeks = {
  /** The SKU as it was bought before. If a replacement comes instead, it is in `friday.standIn`. */
  sku: string;
  product: Product;
  /** One entry per past order, oldest first; null when the item was not in it. */
  past: ({ qty: number; price: number } | null)[];
  friday: FridayLine | null;
};

export const fridayFromDraft = (lines: RebuiltLine[]) =>
  new Map<string, FridayLine>(
    lines.map((l) => [l.replaces?.sku ?? l.sku, { qty: l.qty, price: l.price, late: l.backordered, restockOn: l.restockOn, needsChoice: l.needsChoice, standIn: l.replaces && l.product }]),
  );

/** A sent order does not say what is short, so that comes from the same line rebuilt with today's stock. */
export const casesLate = (line: OrderLine, today: RebuiltLine[]) => Math.min(line.qty, today.find((t) => t.sku === line.sku)?.backordered ?? 0);

/** A sent order. A new item of the same kind as a discontinued one it no longer has is shown in that item's place. */
export function fridayFromOrder(order: Order, before: Order | undefined, today: RebuiltLine[]) {
  const had = before?.lines.map((l) => product(l.sku)) ?? [];
  const gone = had.filter((p) => p.discontinued && !order.lines.some((l) => l.sku === p.sku));
  return new Map<string, FridayLine>(
    order.lines.map((l) => {
      const item = product(l.sku);
      const replaced = had.includes(item) ? undefined : gone.find((p) => p.kind === item.kind);
      const late = casesLate(l, today);
      return [replaced?.sku ?? l.sku, { qty: l.qty, price: l.casePrice, late, restockOn: today.find((t) => t.sku === l.sku)?.restockOn, needsChoice: false, standIn: replaced && item }];
    }),
  );
}

/** This Friday's items first, in the order of the cart, then what was bought before and is not in it. */
export function itemWeeks(past: Order[], friday: Map<string, FridayLine>): ItemWeeks[] {
  const skus = new Set([...friday.keys(), ...past.toReversed().flatMap((o) => o.lines.map((l) => l.sku))]);
  return [...skus].map((sku) => ({
    sku,
    product: product(sku),
    past: past.map((order) => {
      const line = order.lines.find((l) => l.sku === sku);
      return line ? { qty: line.qty, price: line.casePrice } : null;
    }),
    friday: friday.get(sku) ?? null,
  }));
}
