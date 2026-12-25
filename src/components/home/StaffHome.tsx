"use client";

import { useState } from "react";
import { Check, ClipboardList } from "lucide-react";
import { salesWeeks, type WeekEntry } from "@/lib/desk";
import { shortDate } from "@/lib/format";
import type { User } from "@/lib/types";
import { customerName, plural } from "../session";
import { PageHead } from "../ui";
import { Figures } from "./Figures";
import { ReorderMessage, WinBackMessage } from "./MessagePanel";
import { useDesk, type Desk } from "./useDesk";
import { WeekChart } from "./WeekChart";
import { WinBackCard } from "./WinBackCard";

const WEEKS_BACK = 8;
const WEEKS_AHEAD = 3;

/** The rep's morning: who is about to run out, who has stopped buying, and a message ready for each. */
export function StaffHome({ user }: { user: User }) {
  const { desk, error, reload } = useDesk();
  if (error) return <p className="error" role="alert">{error}</p>;
  if (!desk) return <p className="quiet">Loading your customers…</p>;
  return <Morning user={user} desk={desk} onFloorChanged={reload} />;
}

function Morning({ user, desk, onFloorChanged }: { user: User; desk: Desk; onFloorChanged: () => Promise<void> }) {
  const { accounts, lapsed, winBack, asOf } = desk;
  const [writingTo, setWritingTo] = useState<WeekEntry | "win back" | null>(null);

  const weeks = salesWeeks(accounts, asOf, WEEKS_BACK, WEEKS_AHEAD);
  const thisWeek = weeks[WEEKS_BACK];
  const dueNow = thisWeek.entries.filter((e) => e.state === "due");
  const today = new Date(`${asOf}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  const callList = [
    ...dueNow.map((e) => `${customerName(e.customerId)}: ${e.daysLate > 0 ? `order was due ${shortDate(e.on)}` : `order due ${shortDate(e.on)}`}`),
    ...lapsed.map((l) => `${customerName(l.customerId)}: stopped buying, last order ${shortDate(l.lastOn)}`),
  ].join("\n");

  return (
    <div className="full-page">
      <PageHead title={`Good morning, ${user.name.split(" ")[0]}`} note={`${today}. ${plural(dueNow.length, "customer is", "customers are")} due to reorder, ${lapsed.length} stopped buying.`}>
        <CopyButton text={callList} />
      </PageHead>

      <div className="home-grid">
        <Figures desk={desk} thisWeek={thisWeek} canSetFloor={user.role === "owner"} onFloorChanged={onFloorChanged} />
        <WeekChart weeks={weeks} current={WEEKS_BACK} asOf={asOf} onWrite={setWritingTo} />
        <WinBackCard winBack={winBack} account={accounts.find((a) => a.customerId === winBack?.lapsed.customerId)} onWrite={() => setWritingTo("win back")} />
      </div>

      {writingTo === "win back" && winBack && <WinBackMessage desk={desk} repName={user.name} lapsed={winBack.lapsed} onClose={() => setWritingTo(null)} />}
      {writingTo && writingTo !== "win back" && <ReorderMessage desk={desk} repName={user.name} entry={writingTo} onClose={() => setWritingTo(null)} />}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button className="button" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}>
      {copied ? <Check className="icon" /> : <ClipboardList className="icon" />}
      {copied ? "Copied" : "Copy call list"}
    </button>
  );
}
