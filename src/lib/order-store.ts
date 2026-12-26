import { MARGIN_FLOOR } from "./accounts";
import { DECISIONS, ORDERS } from "./seed";
import type { Decision, Order, OrderStatus } from "./types";
import { findWork, type WorkEntry } from "./work";

// Where orders and replacement answers are kept. The routes only talk to this interface:
// the demo keeps everything in server memory, and with DATABASE_URL set the same calls go to
// Postgres (postgres-store.ts, tables in supabase/migrations).

export type NewOrder = Omit<Order, "id">;

/** The lowest margin an order may have, as a share of its price, and who set it. */
export type MarginFloor = { floor: number; setBy?: string };

export interface OrderStore {
  /** A customer's orders, newest first. */
  orders(customerId: string): Promise<Order[]>;
  /** Orders of several customers, newest first. */
  ordersOf(customerIds: string[]): Promise<Order[]>;
  /** Saves an order and the buyer's answers to replacement offers together, and returns it with its new id. */
  addOrder(order: NewOrder, decisions: Decision[]): Promise<Order>;
  /**
   * Approves or declines an order that is waiting. Returns undefined when there is no such order
   * for this customer or it is no longer waiting, so two approvers cannot both act on it.
   */
  decide(id: string, customerId: string, status: Extract<OrderStatus, "sent" | "declined">, approvedBy: string): Promise<Order | undefined>;
  /** Every answer to a replacement offer, for the back office. */
  decisions(): Promise<Decision[]>;
  marginFloor(): Promise<MarginFloor>;
  setMarginFloor(floor: number, setBy: string): Promise<MarginFloor>;
  /** Counts one call to Claude. False once the day has used up its limit. */
  takeAiCall(day: string, limit: number): Promise<boolean>;
  /** Everything the warehouse, purchasing and payments did, in order. */
  workLog(): Promise<WorkEntry[]>;
  /** Adds one step. False when somebody already did it. */
  addWork(entry: WorkEntry): Promise<boolean>;
  /** Puts the demo back to its first orders, answers and margin floor, with an empty work log. */
  reset(): Promise<void>;
}

export const newestFirst = (a: Order, b: Order) => b.placedOn.localeCompare(a.placedOn) || b.id.localeCompare(a.id);

/** The seeded orders end just before this one. */
export const FIRST_NEW_NUMBER = 10561;

/** The demo store: seed data in server memory, reset on restart. */
export function memoryStore(): OrderStore {
  let orders = structuredClone(ORDERS);
  let decisions = structuredClone(DECISIONS);
  let nextNumber = FIRST_NEW_NUMBER;
  const aiCalls = new Map<string, number>();
  let work: WorkEntry[] = [];
  let marginFloor: MarginFloor = { floor: MARGIN_FLOOR };

  return {
    async orders(customerId) {
      return orders.filter((o) => o.customerId === customerId).sort(newestFirst);
    },
    async ordersOf(customerIds) {
      return orders.filter((o) => customerIds.includes(o.customerId)).sort(newestFirst);
    },
    async addOrder(order, answers) {
      const saved = { ...order, id: `NF-${nextNumber++}` };
      orders.push(saved);
      decisions.push(...answers);
      return saved;
    },
    async decide(id, customerId, status, approvedBy) {
      const order = orders.find((o) => o.id === id && o.customerId === customerId && o.status === "waiting");
      if (!order) return undefined;
      Object.assign(order, { status, approvedBy });
      return order;
    },
    async decisions() {
      return decisions;
    },
    async marginFloor() {
      return marginFloor;
    },
    async setMarginFloor(floor, setBy) {
      marginFloor = { floor, setBy };
      return marginFloor;
    },
    async takeAiCall(day, limit) {
      const calls = aiCalls.get(day) ?? 0;
      if (calls >= limit) return false;
      aiCalls.set(day, calls + 1);
      return true;
    },
    async workLog() {
      return work;
    },
    async addWork(entry) {
      if (findWork(work, entry.kind, entry.subject)) return false;
      work.push(entry);
      return true;
    },
    async reset() {
      work = [];
      orders = structuredClone(ORDERS);
      decisions = structuredClone(DECISIONS);
      nextNumber = FIRST_NEW_NUMBER;
      marginFloor = { floor: MARGIN_FLOOR };
    },
  };
}
