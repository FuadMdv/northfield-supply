// The words of the business: what Northfield sells, who orders it and what an order is.

export type Category = "Disposables" | "Gloves" | "Cleaning" | "Paper" | "Food storage";

export type Product = {
  sku: string;
  name: string;
  category: Category;
  /** What it is, for finding replacements: two products of one kind can stand in for each other. */
  kind: string;
  /** Size that has to match for a replacement, e.g. "2 oz" or "Medium". */
  size?: string;
  /** How many units are in one case, and what a unit is. */
  packUnits: number;
  unit: string;
  /** Plain facts a buyer cares about: "fits 200-series lids", "compostable", "latex". */
  facts: string[];
  discontinued?: boolean;
};

/** Buyers and approvers work for the restaurant; reps and the owner work for Northfield. */
export type Role = "buyer" | "approver" | "rep" | "owner";

export type User = {
  id: string;
  name: string;
  role: Role;
  title: string;
  /** The customer account this person orders for, or, for Northfield staff, the account open on screen. */
  customerId: string;
  /** Buyers can send orders up to this total without an approver. */
  orderLimit?: number;
};

export type Customer = {
  id: string;
  name: string;
  /** Street and district only. */
  address: string;
  creditLimit: number;
  /** What they owe, in dollars. */
  openInvoices: number;
  /** Facts the customer never wants in a replacement, e.g. "latex". */
  blocked: string[];
  repId: string;
};

export type OrderLine = { sku: string; qty: number; casePrice: number };

/** "packed" is not stored with the order: it comes from the work log, see warehouse.ts. */
export type OrderStatus = "draft" | "waiting" | "sent" | "packed" | "delivered" | "declined";

export type Order = {
  id: string;
  customerId: string;
  placedBy: string;
  placedOn: string; // ISO date
  status: OrderStatus;
  lines: OrderLine[];
  total: number;
  approvedBy?: string;
  note?: string;
  /** Cases on the truck by SKU, once the warehouse has packed the order. */
  packed?: Record<string, number>;
};

/** A buyer's answer to an offered replacement. Refusals feed the back office. */
export type Decision = {
  customerId: string;
  discontinuedSku: string;
  offeredSku: string;
  accepted: boolean;
  on: string;
};

/** How buyers answered one replacement offer, for the back office. */
export type ReplacementStat = { discontinuedSku: string; offeredSku: string; accepted: number; refused: number; refusedBy: string[] };
