import { cookies } from "next/headers";
import { visibleCustomers } from "./access";
import { memoryStore, type OrderStore } from "./order-store";
import { connect, postgresStore } from "./postgres-store";
import { balances } from "./receivables";
import { CUSTOMERS, USERS } from "./seed";
import type { Customer, User } from "./types";
import { withDelivery } from "./warehouse";

// With DATABASE_URL set, orders live in Postgres; without it, in server memory (reset on restart).
// Kept on globalThis so dev reloads and every route share one store and one connection pool.
const g = globalThis as unknown as { __northfieldStore?: OrderStore; dbNorthfield?: ReturnType<typeof connect> };
export const database = () => g.dbNorthfield ??= connect(process.env.DATABASE_URL!);
export const store = (): OrderStore =>
  (g.__northfieldStore ??= process.env.DATABASE_URL ? postgresStore(database()) : memoryStore());

export const USER_COOKIE = "nf_user";

/** Who is signed in. The demo lets anyone switch between four people; a real build uses Supabase Auth. */
export async function currentUser(): Promise<User> {
  const id = (await cookies()).get(USER_COOKIE)?.value;
  // A new visitor starts as the owner: that is who buys software like this.
  return USERS.find((u) => u.id === id) ?? USERS.find((u) => u.role === "owner")!;
}

export function customerOf(user: User): Customer {
  const customer = CUSTOMERS.find((c) => c.id === user.customerId);
  if (!customer) throw new Error(`No customer ${user.customerId}`);
  return customer;
}

/** The customer with what they owe right now, for the credit check. */
export async function withBalance(customer: Customer): Promise<Customer> {
  const [orders, log] = await Promise.all([store().orders(customer.id), store().workLog()]);
  return { ...customer, openInvoices: balances(orders, log).get(customer.id) ?? 0 };
}

/** One restaurant's orders as it sees them: packed and delivered included, newest first. */
export async function ordersOfCustomer(customerId: string) {
  const [orders, log] = await Promise.all([store().orders(customerId), store().workLog()]);
  return withDelivery(orders, log);
}

/** Orders of every account this person may see. */
export const ordersVisibleTo = (user: User) => store().ordersOf(visibleCustomers(user).map((c) => c.id));

/** The order "Repeat last order" starts from: the newest one that was not declined. */
export async function lastOrder(customerId: string) {
  return (await ordersOfCustomer(customerId)).find((o) => o.status !== "declined");
}
