import { demoErp } from "./erp";
import { balances } from "./receivables";
import { pricedOrders, SALES_AS_OF } from "./sales";
import { CUSTOMERS } from "./seed";
import type { Order } from "./types";
import { findWork, type Cases, type WorkEntry } from "./work";

// Friday's truck: every order that came in since the last one, from the portal or by phone.

const LAST_TRUCK = "2026-12-11";

/** Cases that were already missing when an order came in by phone. Portal orders are checked against today's stock. */
const SHORT_BY_PHONE: Record<string, Cases> = { "INV-fenwick-2026-12-14": { "FS-FOIL18": 5 } };

export type TruckLine = {
  sku: string;
  ordered: number;
  /** Cases on the shelf for this order. */
  available: number;
  /** Cases on the truck, once the order is packed. */
  packed?: number;
  restockOn?: string;
};

export type TruckOrder = {
  id: string;
  customerId: string;
  placedOn: string;
  status: "held" | "to pack" | "packed" | "delivered";
  /** Why it is held: with this order the customer would owe more than their limit. */
  overLimitBy?: number;
  lines: TruckLine[];
};

export function truckOrders(orders: Order[], log: WorkEntry[]): TruckOrder[] {
  const owed = balances(orders, log);
  return pricedOrders(orders)
    .filter((o) => o.on > LAST_TRUCK && o.on <= SALES_AS_OF && o.status !== "waiting")
    .sort((a, b) => a.on.localeCompare(b.on))
    .map((o) => {
      const packed = findWork(log, "packed", o.id);
      const delivered = findWork(log, "delivered", o.id);
      const customer = CUSTOMERS.find((c) => c.id === o.customerId)!;
      const total = o.lines.reduce((sum, l) => sum + l.qty * l.casePrice, 0);
      const over = (owed.get(o.customerId) ?? 0) + total - customer.creditLimit;
      const held = !packed && over > 0 && !findWork(log, "released", o.id);
      return {
        id: o.id,
        customerId: o.customerId,
        placedOn: o.on,
        status: delivered ? "delivered" : packed ? "packed" : held ? "held" : "to pack",
        ...(held ? { overLimitBy: over } : {}),
        lines: o.lines.map((l) => {
          const stock = demoErp.stock(l.sku);
          const short = o.id.startsWith("INV-") ? SHORT_BY_PHONE[o.id]?.[l.sku] ?? 0 : Math.max(0, l.qty - stock.onHand);
          return {
            sku: l.sku,
            ordered: l.qty,
            available: l.qty - short,
            ...(packed ? { packed: packed.cases?.[l.sku] ?? 0 } : {}),
            ...(stock.restockOn ? { restockOn: stock.restockOn } : {}),
          };
        }),
      };
    });
}

/** Checks the cases a packer typed in. Returns what is wrong, or nothing. */
export function packingProblem(order: TruckOrder, cases: Cases): string | undefined {
  if (order.status === "held") return "This order is on hold until the customer pays or the owner releases it.";
  if (order.status !== "to pack") return "This order is already packed.";
  if (Object.keys(cases).some((sku) => !order.lines.some((l) => l.sku === sku))) return "There is an item that is not in this order.";
  if (order.lines.some((l) => (cases[l.sku] ?? 0) > l.available)) return "There are not that many cases on the shelf.";
  if (order.lines.every((l) => !cases[l.sku])) return "Pack at least one case.";
}

/** The customer's own orders with what the warehouse did to them. */
export function withDelivery(orders: Order[], log: WorkEntry[]): Order[] {
  return orders.map((order) => {
    const packed = findWork(log, "packed", order.id);
    if (!packed) return order;
    return { ...order, status: findWork(log, "delivered", order.id) ? "delivered" : "packed", packed: packed.cases };
  });
}
