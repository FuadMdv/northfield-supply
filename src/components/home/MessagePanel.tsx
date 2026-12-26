import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { product } from "@/lib/catalog";
import { itemsDue, reorderMessage, winBackMessage, type DueItem, type WeekEntry } from "@/lib/desk";
import type { LapsedCustomer } from "@/lib/accounts";
import type { Stock } from "@/lib/erp";
import { shortDate } from "@/lib/format";
import { customerName, plural } from "../session";
import { Drawer } from "../ui";
import type { Desk } from "./useDesk";

type MessagePanelProps = {
  customer: string;
  note: string;
  message: string;
  items?: DueItem[];
  stock?: Map<string, Stock>;
  onClose: () => void;
  children?: ReactNode;
};

/** A message to read, change and copy. The portal does not send it. */
export function MessagePanel({ customer, note, message, items = [], stock, onClose, children }: MessagePanelProps) {
  const [text, setText] = useState(message);
  const [copied, setCopied] = useState(false);

  const copy = (
    <button className="button button-main" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}>
      {copied ? <Check className="icon" /> : <Copy className="icon" />}
      {copied ? "Copied, paste it into your email" : "Copy the message"}
    </button>
  );

  return (
    <Drawer title={customer} note={note} onClose={onClose} footer={copy}>
      <textarea className="message" aria-label={`Message to ${customer}`} value={text} onChange={(e) => { setText(e.target.value); setCopied(false); }} />
      {children}
      {items.length > 0 && (
        <dl className="usual-items">
          {items.map((item) => (
            <div key={item.sku}>
              <dt>{product(item.sku).name}<small>{itemNote(item, stock?.get(item.sku))}</small></dt>
              <dd>{plural(item.qty, "case")}</dd>
            </div>
          ))}
        </dl>
      )}
    </Drawer>
  );
}

/** A problem with the item comes first; otherwise what the number of cases is based on. */
function itemNote(item: DueItem, stock?: Stock) {
  if (item.discontinued) return <span className="bad">Discontinued</span>;
  if (stock && stock.onHand < item.qty) return <span className="bad">{stock.onHand} in stock{stock.restockOn && `, more on ${shortDate(stock.restockOn)}`}</span>;
  return `Usually ${item.qtyLow === item.qtyHigh ? item.qty : `${item.qtyLow} to ${item.qtyHigh}`}, from ${item.past.length} orders`;
}

type CustomerMessageProps = { desk: Desk; repName: string; onClose: () => void };

/** A reminder with the usual order, for a customer who is due. */
export function ReorderMessage({ desk, repName, entry, onClose }: CustomerMessageProps & { entry: WeekEntry }) {
  const name = customerName(entry.customerId);
  const items = itemsDue(desk.accounts.find((a) => a.customerId === entry.customerId)!, entry.on, desk.forecasts);
  return (
    <MessagePanel
      customer={name}
      note={entry.daysLate > 0 ? `Order was due ${shortDate(entry.on)}` : `Order due ${shortDate(entry.on)}`}
      message={reorderMessage(name, repName, entry, items, desk.asOf)}
      items={items}
      stock={desk.stock}
      onClose={onClose}
    />
  );
}

/** A note to a customer who stopped buying. */
export function WinBackMessage({ desk, repName, lapsed, onClose }: CustomerMessageProps & { lapsed: LapsedCustomer }) {
  const name = customerName(lapsed.customerId);
  const found = desk.winBack?.lapsed.customerId === lapsed.customerId ? desk.winBack : undefined;
  return (
    <MessagePanel customer={name} note={`Last order ${shortDate(lapsed.lastOn)}`} message={winBackMessage(name, repName, lapsed, found?.dropped, found?.offer)} onClose={onClose}>
      {found?.offer?.reasonBy === "ai" && (
        <p className="quiet">Claude picked the replacement from the catalog.{found.recorded && " This is a saved answer: Claude is off right now."}</p>
      )}
    </MessagePanel>
  );
}
