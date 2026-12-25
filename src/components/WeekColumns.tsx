import { useState } from "react";
import { shortDate, usd } from "@/lib/format";

export type WeekSum = { start: string; ordered: number; expected: number };

export const weekTotal = ({ ordered, expected }: WeekSum) => ordered + expected;

/** A round step that fits the tallest column in three or four steps. */
function axisStep(highest: number) {
  const size = 10 ** Math.floor(Math.log10(Math.max(1, highest / 3)));
  return [1, 2, 2.5, 5, 10].map((n) => n * size).find((step) => highest / step <= 3.2)!;
}

type WeekColumnsProps = { weeks: WeekSum[]; current: number; currentLabel: string; selected: number; onSelect: (index: number) => void };

/** Money by week with a scale. The part that is only expected is lighter. A click picks a week. */
export function WeekColumns({ weeks, current, currentLabel, selected, onSelect }: WeekColumnsProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const highest = Math.max(...weeks.map(weekTotal));
  const step = axisStep(highest);
  const top = step * Math.ceil(highest / step);
  const marks = Array.from({ length: Math.round(top / step) + 1 }, (_, n) => top - n * step);
  return (
    <div className="week-chart" onMouseLeave={() => setHovered(null)}>
      <div className="week-axis" aria-hidden>{marks.map((mark) => <span key={mark}>{mark ? `$${mark / 1000}k` : "$0"}</span>)}</div>
      <div className="week-columns">
        {weeks.map((week, n) => (
          <button
            key={week.start}
            className="week"
            aria-pressed={n === selected}
            aria-label={`${n === current ? currentLabel : `Week of ${shortDate(week.start)}`}: ${usd(weekTotal(week))}`}
            onClick={() => onSelect(n)}
            onMouseEnter={() => setHovered(n)}
          >
            <span className="week-plot"><span className="week-column" style={{ height: `${(weekTotal(week) / top) * 100}%` }}>
              {(hovered ?? selected) === n && <span className="week-tip">{usd(weekTotal(week))}</span>}
              {week.expected > 0 && <i className="expected" style={{ flexGrow: week.expected }} />}
              {week.ordered > 0 && <i className="ordered" style={{ flexGrow: week.ordered }} />}
            </span></span>
            <span className="week-label">{(n - current) % 3 === 0 && (n === current ? currentLabel : shortDate(week.start))}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
