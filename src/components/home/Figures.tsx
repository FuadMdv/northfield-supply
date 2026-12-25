import { useState, type FormEvent } from "react";
import { CalendarClock, Percent, SlidersHorizontal, UserX } from "lucide-react";
import type { SalesWeek } from "@/lib/desk";
import { percent, usd } from "@/lib/format";
import { customerName, plural } from "../session";
import { Drawer, Figure, sendJson } from "../ui";
import type { Desk } from "./useDesk";

type FiguresProps = { desk: Desk; thisWeek: SalesWeek; canSetFloor: boolean; onFloorChanged: () => Promise<void> };

export function Figures({ desk, thisWeek, canSetFloor, onFloorChanged }: FiguresProps) {
  const [settingFloor, setSettingFloor] = useState(false);
  const { accounts, lapsed, marginFloor } = desk;

  const due = thisWeek.entries.filter((e) => e.state === "due").length;
  const weekTotal = thisWeek.ordered + thisWeek.expected;

  const atRisk = lapsed.reduce((sum, l) => sum + l.yearlySalesAtRisk, 0);
  const yearly = accounts.reduce((sum, a) => sum + a.yearly, 0);

  // Customers who stopped earn nothing now, so the margin is of those still buying, by size.
  const buying = accounts.filter((a) => a.state !== "quiet");
  const margin = buying.reduce((sum, a) => sum + a.margin * a.monthly, 0) / (buying.reduce((sum, a) => sum + a.monthly, 0) || 1);
  const thinnest = buying.toSorted((a, b) => a.margin - b.margin)[0];

  return (
    <>
      <Figure icon={CalendarClock} label="Still due this week" value={usd(thisWeek.expected)} share={weekTotal ? thisWeek.expected / weekTotal : 0} tone="due">
        <b>{plural(due, "customer")}</b> of the {usd(weekTotal)} week
      </Figure>
      <Figure icon={UserX} label="Lost if they stay away" value={usd(atRisk)} share={yearly ? atRisk / yearly : 0} tone="lost">
        <b>{plural(lapsed.length, "customer")}</b> {percent(yearly ? atRisk / yearly : 0)} of yearly sales
      </Figure>
      <Figure
        icon={Percent}
        label="Margin before freight"
        value={percent(margin)}
        share={margin}
        tone="earned"
        action={canSetFloor && <button className="icon-button" onClick={() => setSettingFloor(true)} aria-label="Change the margin floor"><SlidersHorizontal className="icon" /></button>}
      >
        {thinnest && thinnest.margin < marginFloor
          ? <><b className="bad">{customerName(thinnest.customerId)} {percent(thinnest.margin)}</b> floor {percent(marginFloor)}</>
          : <>Everyone is above the {percent(marginFloor)} floor</>}
      </Figure>
      {settingFloor && <FloorPanel floor={marginFloor} onClose={() => setSettingFloor(false)} onSaved={onFloorChanged} />}
    </>
  );
}

/** Only the owner opens this; the server checks it again. */
function FloorPanel({ floor, onClose, onSaved }: { floor: number; onClose: () => void; onSaved: () => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(new FormData(event.currentTarget).get("floor"));
    try {
      await sendJson("/api/margins/floor", "PATCH", { floor: value / 100 });
      await onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Drawer title="Margin floor" note="The lowest margin an order may have, before freight." onClose={onClose}>
      <form className="floor-form" onSubmit={save}>
        <label htmlFor="floor">Floor, %</label>
        <input id="floor" name="floor" type="number" min={0} max={90} step={0.5} required defaultValue={Math.round(floor * 1000) / 10} />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button button-main">Save the floor</button>
      </form>
    </Drawer>
  );
}
