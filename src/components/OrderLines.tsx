import { product } from "@/lib/catalog";
import { usd } from "@/lib/format";
import type { Order } from "@/lib/types";

/** The lines of an order that was already sent, at the prices it was sent with. Every stroke is one case. */
export function OrderLines({ order }: { order: Order }) {
  return (
    <table className="table sent-lines">
      <thead><tr><th>Item</th><th>Cases</th><th className="num">Case price</th><th className="num">Total</th></tr></thead>
      <tbody>
        {order.lines.map((l) => (
          <tr key={l.sku}>
            <td>{product(l.sku).name}{order.packed && order.packed[l.sku] !== l.qty && <small className="act">{order.packed[l.sku] ?? 0} came, you pay for those</small>}</td>
            <td><b>{l.qty}</b></td>
            <td className="num">{usd(l.casePrice)}</td>
            <td className="num"><b>{usd(l.qty * l.casePrice)}</b></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
