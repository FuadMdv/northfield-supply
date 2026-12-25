import { useState } from "react";
import { PackageX, Users } from "lucide-react";
import type { AccountHealth } from "@/lib/accounts";
import { product } from "@/lib/catalog";
import { percent, shortDate, usd } from "@/lib/format";
import { useDesk, type Desk } from "../home/useDesk";
import { customerName, plural } from "../session";
import { Drawer, PageHead } from "../ui";

function whenDue(a: AccountHealth) {
  if (a.state === "quiet") return `None for ${a.daysLate + a.everyDays} days`;
  return a.daysLate > 0 ? `${plural(a.daysLate, "day")} late` : `Due ${shortDate(a.nextOn)}`;
}

/** Every account by its own pace: who keeps it, who is late and who has stopped. A row opens the customer. */
export function CustomersView({ onOpen }: { onOpen: (customerId: string) => void }) {
  const { desk, error } = useDesk();
  const [showShort, setShowShort] = useState(false);
  if (error) return <p className="error" role="alert">{error}</p>;
  if (!desk) return <p className="quiet">Loading your customers…</p>;

  return (
    <div className="full-page">
      <PageHead title="Customers" note={`Orders up to ${shortDate(desk.asOf)}`}>
        <button className="button" onClick={() => setShowShort(true)}><PackageX className="icon" />What ran short</button>
      </PageHead>
      <Accounts desk={desk} onOpen={onOpen} />
      {showShort && <ShortItems desk={desk} onClose={() => setShowShort(false)} />}
    </div>
  );
}

/** Where stock let customers down: items that came short, and replacements they did not want. */
function ShortItems({ desk, onClose }: { desk: Desk; onClose: () => void }) {
  const short = desk.shortages.toSorted((a, b) => b.casesShort - a.casesShort);
  const refused = desk.replacements.filter((r) => r.refused > 0);
  return (
    <Drawer title="What ran short" note="Cases that did not come in the last 30 days." onClose={onClose}>
      <ul className="rows">
        {short.map((s) => <li key={s.sku}><b>{product(s.sku).name}</b><span>{plural(s.casesShort, "case")}</span></li>)}
      </ul>
      {refused.length > 0 && (
        <>
          <h3 className="rows-title">Replacements they refused</h3>
          <ul className="rows">
            {refused.map((r) => <li key={`${r.discontinuedSku}>${r.offeredSku}`}><b>{product(r.offeredSku).name}</b><span>{r.refused} of {r.refused + r.accepted}</span></li>)}
          </ul>
        </>
      )}
    </Drawer>
  );
}

/** One line for each account: how often it orders, how much, when the next order is due and what we earn on it. */
function Accounts({ desk: { accounts, marginFloor }, onOpen }: { desk: Desk; onOpen: (customerId: string) => void }) {
  const largest = Math.max(1, ...accounts.map((a) => a.averageOrder));
  return (
    <section className="card">
      <header className="card-head"><Users className="icon" /><h2>Who orders when</h2></header>
      <table className="table accounts">
        <thead><tr><th>Customer</th><th>Last order</th><th>Next order</th><th>Usual order</th><th className="num">Margin</th></tr></thead>
        <tbody>
          {accounts.map((a) => (
            <tr key={a.customerId} data-open onClick={() => onOpen(a.customerId)}>
              <td><button className="row-button">{customerName(a.customerId)}</button><small>Every {a.everyDays} days</small></td>
              <td>{shortDate(a.lastOn)}</td>
              <td className={a.state !== "on time" ? "bad" : undefined}>{whenDue(a)}</td>
              <td><div className="usual"><b>{usd(a.averageOrder)}</b><span><i style={{ width: `${(a.averageOrder / largest) * 100}%` }} /></span></div></td>
              <td className={a.margin < marginFloor ? "num bad" : "num"}>{percent(a.margin)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
