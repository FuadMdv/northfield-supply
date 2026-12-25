import { useState } from "react";
import { ChartColumn } from "lucide-react";
import { packLabel } from "@/lib/catalog";
import type { ReorderForecast } from "@/lib/forecast";
import { shortDate, usd } from "@/lib/format";
import type { FridayLine, ItemWeeks } from "@/lib/weeks";
import { CategoryIcon } from "../CategoryIcon";
import { WeekColumns } from "../WeekColumns";
import { casesOn, historyOf, type Week } from "./history";

/** So many fit on a laptop without scrolling. */
const FIRST_ITEMS = 6;

type SpendingCardProps = { items: ItemWeeks[]; weeks: Week[]; forecasts: ReorderForecast[]; friday: number; onItem: (sku: string) => void };

/** What each weekly order cost, this Friday's last. A click on a week lists what was in it. */
export function SpendingCard({ items, weeks, forecasts, friday, onItem }: SpendingCardProps) {
  const [selected, setSelected] = useState(weeks.length);
  const [showsAll, setShowsAll] = useState(false);
  const isFriday = selected === weeks.length;
  const columns = [...weeks.map(({ on, total }) => ({ start: on, ordered: total, expected: 0 })), { start: "friday", ordered: friday, expected: 0 }];

  const rows = items.flatMap((item) => {
    if (isFriday) return item.friday ? [{ item, cases: fridayCases(item.friday), note: fridayNote(item.friday) }] : [];
    const cases = casesOn(historyOf(forecasts, item.sku), weeks[selected].on);
    return cases ? [{ item, cases, note: null }] : [];
  });

  return (
    <section className="card week-card">
      <header className="card-head">
        <ChartColumn className="icon" />
        <h2>Orders by week</h2>
      </header>
      <p className="lead"><strong>{usd(columns[selected].ordered)}</strong>{isFriday ? "this Friday, so far" : `delivered ${shortDate(weeks[selected].on)}`}</p>
      <WeekColumns weeks={columns} current={weeks.length} currentLabel="Friday" selected={selected} onSelect={setSelected} />

      <header className="items-head">
        <h3>{isFriday ? "Cases on Friday's order" : `Cases ordered ${shortDate(weeks[selected].on)}`}</h3>
        {rows.length > FIRST_ITEMS && <button className="link" onClick={() => setShowsAll(!showsAll)}>{showsAll ? "Show fewer" : `Show all ${rows.length}`}</button>}
      </header>
      <ul className="week-list">
        {(showsAll ? rows : rows.slice(0, FIRST_ITEMS)).map(({ item, cases, note }) => {
          const shown = (isFriday && item.friday?.standIn) || item.product;
          return (
            <li key={item.sku}>
              <button className="week-entry" onClick={() => onItem(item.sku)}>
                <span className="item-icon"><CategoryIcon category={shown.category} /></span>
                <span><b>{shown.name}</b><small className={note ? "act" : undefined}>{note ?? packLabel(shown)}</small></span>
                <span className="week-amount">{cases}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const fridayCases = ({ qty, needsChoice }: FridayLine) => (needsChoice ? null : qty);

function fridayNote({ needsChoice, late }: FridayLine) {
  if (needsChoice) return "Discontinued";
  return late > 0 ? `${late} not coming Friday` : null;
}
