"use client";

import { useState } from "react";
import { CalendarClock, Check, Clock, Mail, Receipt, Users } from "lucide-react";
import { days } from "@/lib/accounts";
import { paymentReminder } from "@/lib/desk";
import { shortDate, usd } from "@/lib/format";
import type { OpenInvoice } from "@/lib/receivables";
import { CUSTOMERS } from "@/lib/seed";
import type { User } from "@/lib/types";
import { MessagePanel } from "../home/MessagePanel";
import { customerName, plural } from "../session";
import { Figure, PageHead, ShareBar } from "../ui";
import { useStaffData } from "./useStaffData";

type Payments = { asOf: string; invoices: OpenInvoice[] };
type Debtor = { customerId: string; owed: number; late: number; daysLate: number; invoices: OpenInvoice[] };

const amount = (invoices: OpenInvoice[]) => invoices.reduce((sum, i) => sum + i.amount, 0);

/** Customers who owe money, the longest delay first. */
function debtors(invoices: OpenInvoice[]): Debtor[] {
  return [...new Set(invoices.map((i) => i.customerId))]
    .map((customerId) => {
      const own = invoices.filter((i) => i.customerId === customerId);
      return { customerId, invoices: own, owed: amount(own), late: amount(own.filter((i) => i.daysLate > 0)), daysLate: Math.max(...own.map((i) => i.daysLate)) };
    })
    .sort((a, b) => b.daysLate - a.daysLate || b.owed - a.owed);
}

/** Who owes what, how late it is, and a reminder ready for each. */
export function PaymentsView({ user }: { user: User }) {
  const { data, error, busy, change } = useStaffData<Payments>("/api/payments");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  if (!data) return error ? <p className="error" role="alert">{error}</p> : <p className="quiet">Loading the invoices…</p>;

  const { invoices, asOf } = data;
  const list = debtors(invoices);
  const debtor = list.find((d) => d.customerId === pickedId) ?? list[0];
  const owed = amount(invoices);
  const late = invoices.filter((i) => i.daysLate > 0);
  const soon = invoices.filter((i) => i.daysLate === 0 && days(asOf, i.dueOn) <= 7);
  const largest = Math.max(1, ...list.map((d) => d.owed));

  return (
    <div className="full-page">
      <PageHead title="Payments" note="Customers pay within 14 days of the delivery." />
      <div className="figures">
        <Figure icon={Receipt} label="Owed to us" value={usd(owed)}>{plural(list.length, "customer")}, {plural(invoices.length, "invoice")}</Figure>
        <Figure icon={Clock} label="Late" value={usd(amount(late))}>{late.length ? `${plural(late.length, "invoice")} past the date` : "Nobody is late"}</Figure>
        <Figure icon={CalendarClock} label="Due in 7 days" value={usd(amount(soon))}>{plural(soon.length, "invoice")}</Figure>
      </div>

      <div className="split">
        <section className="card">
          <header className="card-head"><Users className="icon" /><h2>Who owes us</h2>
            <ul className="debt-key"><li>Late</li><li>Not due yet</li></ul>
          </header>
          <table className="table debts">
            <thead><tr><th>Customer</th><th>Owed</th><th className="num">Late</th></tr></thead>
            <tbody>
              {list.map((d) => (
                <tr key={d.customerId} data-open aria-selected={d === debtor} onClick={() => setPickedId(d.customerId)}>
                  <td><button className="row-button">{customerName(d.customerId)}</button><small>{plural(d.invoices.length, "invoice")}</small></td>
                  <td><div className="debt"><b>{usd(d.owed)}</b><span style={{ "--size": d.owed / largest } as React.CSSProperties}>{d.late > 0 && <i className="late" style={{ flexGrow: d.late }} />}{d.owed > d.late && <i style={{ flexGrow: d.owed - d.late }} />}</span></div></td>
                  <td className={d.daysLate ? "num bad" : "num quiet"}>{d.daysLate ? plural(d.daysLate, "day") : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && <p className="quiet empty">Every invoice is paid.</p>}
        </section>

        {debtor && <DebtorCard debtor={debtor} busy={busy} error={error} onPaid={(invoiceId) => { setPickedId(debtor.customerId); void change({ invoiceId }); }} onWrite={() => setWriting(true)} />}
      </div>

      {writing && debtor && (
        <MessagePanel
          customer={customerName(debtor.customerId)}
          note={`Owes ${usd(debtor.owed)}${debtor.late ? `, ${usd(debtor.late)} is late` : ""}`}
          message={paymentReminder(customerName(debtor.customerId), user.name, debtor.invoices)}
          onClose={() => setWriting(false)}
        />
      )}
    </div>
  );
}

type DebtorCardProps = { debtor: Debtor; busy: boolean; error: string | null; onPaid: (invoiceId: string) => void; onWrite: () => void };

function DebtorCard({ debtor, busy, error, onPaid, onWrite }: DebtorCardProps) {
  const limit = CUSTOMERS.find((c) => c.id === debtor.customerId)!.creditLimit;
  const left = limit - debtor.owed;
  return (
    <section className="card supplier">
      <header className="card-head"><h2>{customerName(debtor.customerId)}</h2></header>
      <p className="lead"><strong>{usd(debtor.owed)}</strong>of a {usd(limit)} limit</p>
      <ShareBar share={debtor.owed / limit} tone={debtor.late ? "lost" : "due"} />
      <p className="quiet">{left > 0 ? `They can order for ${usd(left)} more.` : `Over the limit by ${usd(-left)}.`}</p>
      <ul className="rows">
        {debtor.invoices.map((i) => (
          <li key={i.id}>
            <span><b>{usd(i.amount)}</b><small className={i.daysLate ? "bad" : undefined}>{i.daysLate ? `${plural(i.daysLate, "day")} late, was due ${shortDate(i.dueOn)}` : `Due ${shortDate(i.dueOn)}`}</small></span>
            <button className="button button-small" disabled={busy} onClick={() => onPaid(i.id)} aria-label={`The ${usd(i.amount)} invoice is paid`}><Check className="icon" />Paid</button>
          </li>
        ))}
      </ul>
      <div className="card-end">
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button button-main" onClick={onWrite}><Mail className="icon" />Write a reminder</button>
      </div>
    </section>
  );
}
