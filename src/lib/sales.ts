import { caseCost } from "./costs";
import { demoErp } from "./erp";
import { INVOICES } from "./invoices";
import { ORDERS } from "./seed";
import type { Order, OrderLine, OrderStatus } from "./types";

// Invoiced sales per customer, as the ERP reports them. Demo data: Bellwood's sales since
// Nov 20 come from its orders in this app, everything else is listed in invoices.ts.

export type Sale = { customerId: string; on: string; revenue: number; cost: number };

/** One line with everything needed to see what it earns, per case. For Northfield staff only. */
export type SaleLine = OrderLine & { listPrice: number; caseCost: number };
export type PricedOrder = { id: string; customerId: string; on: string; status: OrderStatus; lines: SaleLine[] };
export type Invoice = Sale & PricedOrder;

/** The day the demo ledger was exported; "late" and "due" are counted from here. */
export const SALES_AS_OF = "2026-12-18";

const priced = (line: OrderLine, on: string): SaleLine => ({ ...line, listPrice: demoErp.listPrice(line.sku, on), caseCost: caseCost(line.sku) });

const LISTED: PricedOrder[] = Object.entries(INVOICES).flatMap(([customerId, invoices]) =>
  invoices.map(([on, lines]) => ({
    id: `INV-${customerId}-${on}`,
    customerId,
    on,
    status: "delivered",
    lines: lines.map(([sku, qty, casePrice]) => priced({ sku, qty, casePrice }, on)),
  })),
);

/** Portal orders and older invoices with list price and cost on every line. Drafts and declined orders are left out. */
export const pricedOrders = (orders: Order[] = ORDERS): PricedOrder[] => [
  ...orders
    .filter((o) => o.status !== "draft" && o.status !== "declined")
    .map((o) => ({ id: o.id, customerId: o.customerId, on: o.placedOn, status: o.status, lines: o.lines.map((l) => priced(l, o.placedOn)) })),
  ...LISTED,
];

/** What was sold. An order that still waits for approval is not a sale yet. */
export const salesLedger = (orders?: Order[]): Invoice[] =>
  pricedOrders(orders)
    .filter((o) => o.status !== "waiting")
    .map((o) => ({
      ...o,
      revenue: o.lines.reduce((sum, l) => sum + l.qty * l.casePrice, 0),
      cost: o.lines.reduce((sum, l) => sum + l.qty * l.caseCost, 0),
    }));

/** What one customer spent on each delivery day, oldest first. Safe to show to the customer: no cost in it. */
export const spending = (customerId: string) =>
  salesLedger()
    .filter((sale) => sale.customerId === customerId)
    .sort((a, b) => a.on.localeCompare(b.on))
    .map(({ on, revenue }) => ({ on, total: revenue }));
