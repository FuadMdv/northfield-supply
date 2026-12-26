import { addDays, days } from "./accounts";
import { pricedOrders, SALES_AS_OF } from "./sales";
import type { Order } from "./types";
import { findWork, type WorkEntry } from "./work";

// Who owes Northfield money. Older invoices come from the ERP; a new one appears when an order is delivered,
// for the cases that were on the truck.

const TERMS_DAYS = 14;

/** Invoices the ERP reports as unpaid. The rest of the ledger is paid. */
const UNPAID = new Set([
  "NF-10391", "NF-10482",
  "INV-harbor-2026-12-10",
  "INV-fenwick-2026-11-23", "INV-fenwick-2026-11-30", "INV-fenwick-2026-12-08",
  "INV-millstreet-2026-11-28",
  "INV-quarry-2026-12-03",
]);

export type OpenInvoice = { id: string; customerId: string; on: string; dueOn: string; daysLate: number; amount: number };

/** Unpaid invoices, the oldest first. */
export function openInvoices(orders: Order[], log: WorkEntry[]): OpenInvoice[] {
  return pricedOrders(orders)
    .filter((o) => (UNPAID.has(o.id) || findWork(log, "delivered", o.id)) && !findWork(log, "paid", o.id))
    .map((o) => {
      const packed = findWork(log, "packed", o.id)?.cases;
      const on = findWork(log, "delivered", o.id)?.on ?? o.on;
      const dueOn = addDays(on, TERMS_DAYS);
      return {
        id: o.id, customerId: o.customerId, on, dueOn,
        daysLate: Math.max(0, days(dueOn, SALES_AS_OF)),
        amount: o.lines.reduce((sum, l) => sum + (packed ? packed[l.sku] ?? 0 : l.qty) * l.casePrice, 0),
      };
    })
    .sort((a, b) => a.on.localeCompare(b.on));
}

/** What each customer owes now. */
export function balances(orders: Order[], log: WorkEntry[]): Map<string, number> {
  const owed = new Map<string, number>();
  for (const i of openInvoices(orders, log)) owed.set(i.customerId, (owed.get(i.customerId) ?? 0) + i.amount);
  return owed;
}
