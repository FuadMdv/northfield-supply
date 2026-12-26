import { CUSTOMERS } from "@/lib/seed";
import type { Rebuilt, RebuiltLine, SendCheck } from "@/lib/reorder";
import type { Customer, Decision, Order, OrderStatus, User } from "@/lib/types";

// Shapes and words the screens share with the app shell.

export type View = "home" | "overview" | "reorder" | "catalog" | "orders" | "account" | "office" | "customer" | "warehouse" | "purchasing" | "payments";
export type Session = { user: User; customer: Customer; users: User[] };
/** This week's draft at today's prices and stock, and whether this user may send it. */
export type Preview = { rebuilt: Rebuilt; check: SendCheck };
/** A buyer's answer to an offered replacement, sent with the order. */
export type Answer = Omit<Decision, "customerId" | "on">;

export const ROLE_LABEL: Record<User["role"], string> = { buyer: "Buyer", approver: "Approver", rep: "Northfield rep", owner: "Northfield owner" };

export const STATUS_LABEL: Record<OrderStatus, string> = {
  draft: "Draft",
  waiting: "Waiting for approval",
  sent: "Sent to the warehouse",
  packed: "On the truck",
  delivered: "Delivered",
  declined: "Declined",
};

/** The order is with the approver or the warehouse, so there is nothing left to do this week. */
export const isPlaced = (order: Order | null): order is Order => order?.status === "waiting" || order?.status === "sent" || order?.status === "packed";

export const casesIn = (order: Order) => order.lines.reduce((sum, line) => sum + line.qty, 0);

/** Cases that are in the total. An item still waiting for a replacement has no price yet, so it is left out. */
export const casesPriced = (lines: RebuiltLine[]) => lines.reduce((sum, line) => (line.needsChoice ? sum : sum + line.qty), 0);

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const customerName = (id: string) => CUSTOMERS.find((c) => c.id === id)?.name ?? id;
