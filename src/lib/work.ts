// What Northfield's people did after an order came in. Every step is one entry that never changes;
// the warehouse, purchasing and payments screens are worked out from the list.

export type Cases = Record<string, number>;

export type WorkEntry = {
  kind: "packed" | "released" | "delivered" | "paid" | "purchase";
  /** An order for packed, released and delivered, an invoice for paid, a supplier for purchase. */
  subject: string;
  by: string;
  on: string;
  /** Cases by SKU, for a packed order and a purchase. */
  cases?: Cases;
};

export const findWork = (log: WorkEntry[], kind: WorkEntry["kind"], subject: string) => log.find((e) => e.kind === kind && e.subject === subject);
