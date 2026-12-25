import { CUSTOMERS } from "./seed";
import type { Customer, User } from "./types";

// Who may see what. Costs and margins are for Northfield's own people only.

export const isStaff = (user: User) => user.role === "rep" || user.role === "owner";

/** The owner sees every account, a rep the ones they manage, buyers and approvers their own restaurant. */
export function visibleCustomers(user: User): Customer[] {
  if (user.role === "owner") return CUSTOMERS;
  if (user.role === "rep") return CUSTOMERS.filter((c) => c.repId === user.id);
  return CUSTOMERS.filter((c) => c.id === user.customerId);
}
