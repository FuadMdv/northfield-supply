"use client";

import { usd } from "@/lib/format";
import type { User } from "@/lib/types";
import { Initials } from "./Initials";
import { ROLE_LABEL, type Session } from "./session";
import { PageHead, ShareBar } from "./ui";

const WHAT_THEY_CAN_DO: Record<User["role"], (limit?: number) => string> = {
  buyer: (limit) => `Orders up to ${usd(limit ?? 0)}. Over that, the approver signs off.`,
  approver: () => "Approves orders over a buyer's limit. Can order too.",
  rep: () => "Packs the truck, sees stock and late invoices. Cannot place orders.",
  owner: () => "Approves orders to suppliers, releases held orders, sets the lowest margin.",
};


/** How much credit is left, the rules every order follows, and who may do what. */
export function AccountView({ session, onSwitch }: { session: Session; onSwitch: (userId: string) => void }) {
  const { customer, user, users } = session;
  const rep = users.find((u) => u.id === customer.repId);
  const left = customer.creditLimit - customer.openInvoices;

  return (
    <div className="full-page">
      <PageHead title="Account" note={`${customer.name}, ${customer.address}`} />

      <section className="card credit">
        <header className="card-head"><h2>Credit left</h2><span>Limit {usd(customer.creditLimit)}</span></header>
        <strong className="total">{usd(left)}</strong>
        <ShareBar share={left / customer.creditLimit} tone="due" />
        <p>{usd(customer.openInvoices)} is in open invoices.</p>
      </section>

      <div className="account-grid">
        <section className="card">
          <header className="card-head"><h2>People</h2></header>
          <ul className="rows people">
            {users.map((u) => (
              <li key={u.id}>
                <Initials name={u.name} />
                <span><b>{u.name}</b>, {ROLE_LABEL[u.role].toLowerCase().replace("northfield", "Northfield")}<small>{WHAT_THEY_CAN_DO[u.role](u.orderLimit)}</small></span>
                {u.id === user.id ? <span className="quiet">You</span> : <button className="link" onClick={() => onSwitch(u.id)}>View as {u.name.split(" ")[0]}</button>}
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <header className="card-head"><h2>Order rules</h2></header>
          <ul className="rows">
            <li><span><b>Needs approval</b><small>Orders over</small></span><span>{usd(users.find((u) => u.role === "buyer")?.orderLimit ?? 0)}</span></li>
            <li><span><b>Never a replacement</b><small>Anything with</small></span><span>{customer.blocked.length ? customer.blocked.map((b) => b[0].toUpperCase() + b.slice(1)).join(", ") : "No rule"}</span></li>
            <li><span><b>Your contact</b><small>Northfield rep</small></span><span>{rep?.name ?? "Not set"}</span></li>
          </ul>
        </section>
      </div>
    </div>
  );
}
