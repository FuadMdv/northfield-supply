import { useState } from "react";
import { ChartColumn, ChevronRight } from "lucide-react";
import { addDays } from "@/lib/accounts";
import type { SalesWeek, WeekEntry } from "@/lib/desk";
import { shortDate, usd } from "@/lib/format";
import { Initials } from "../Initials";
import { customerName, plural } from "../session";
import { WeekColumns, weekTotal } from "../WeekColumns";

type WeekChartProps = { weeks: SalesWeek[]; current: number; asOf: string; onWrite: (entry: WeekEntry) => void };

/** Orders by week, the coming ones lighter. A click on a week shows the customers behind it. */
export function WeekChart({ weeks, current, asOf, onWrite }: WeekChartProps) {
  const [selected, setSelected] = useState(current);
  const week = weeks[selected];

  return (
    <section className="card week-card">
      <header className="card-head">
        <ChartColumn className="icon" />
        <h2>Orders by week</h2>
        <ul className="week-key"><li>Ordered</li><li>Expected</li></ul>
      </header>
      <p className="lead">
        <strong>{usd(weekTotal(week))}</strong>
        {selected === current ? `this week, ${usd(week.ordered)} already in` : selected > current ? "expected" : "ordered"}
      </p>

      <WeekColumns weeks={weeks} current={current} currentLabel="This week" selected={selected} onSelect={setSelected} />

      <h3>{shortDate(week.start)} to {shortDate(addDays(week.start, 6))}</h3>
      <ul className="week-list">
        {week.entries.map((entry) => <li key={`${entry.customerId}-${entry.on}`}><Entry entry={entry} asOf={asOf} onWrite={onWrite} /></li>)}
      </ul>
    </section>
  );
}

function entryNote({ state, on, daysLate }: WeekEntry, asOf: string) {
  if (state === "ordered") return `Ordered ${shortDate(on)}`;
  if (state === "missed") return `Did not order ${shortDate(on)}`;
  if (daysLate > 0) return `${plural(daysLate, "day")} late`;
  return on === asOf ? "Due today" : `Due ${shortDate(on)}`;
}

/** A customer who is due opens a message with their usual order; the others are only listed. */
function Entry({ entry, asOf, onWrite }: { entry: WeekEntry; asOf: string; onWrite: (entry: WeekEntry) => void }) {
  const name = customerName(entry.customerId);
  const content = (
    <>
      <Initials name={name} />
      <span><b>{name}</b><small className={entry.daysLate > 0 ? "bad" : undefined}>{entryNote(entry, asOf)}</small></span>
      <span className="week-amount">{entry.state === "missed" ? "$0" : usd(entry.amount)}</span>
    </>
  );
  if (entry.state !== "due") return <div className="week-entry">{content}</div>;
  return <button className="week-entry" onClick={() => onWrite(entry)}>{content}<ChevronRight className="icon" /></button>;
}
