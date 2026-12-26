"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Minus, Plus, X, type LucideIcon } from "lucide-react";
import type { AiUsage } from "@/lib/ai";
import { percent } from "@/lib/format";

// Small building blocks shared by every screen.

export function PageHead({ title, note, children }: { title: string; note: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        <p>{note}</p>
      </div>
      {children && <div className="actions">{children}</div>}
    </header>
  );
}

/** A share of a whole as a filled bar. */
export function ShareBar({ share, tone }: { share: number; tone: "due" | "lost" | "earned" }) {
  return <div className={`share-bar share-${tone}`} role="img" aria-label={percent(share)}><i style={{ width: percent(Math.min(1, share)) }} /></div>;
}

type FigureProps = { icon: LucideIcon; label: string; value: string; share?: number; tone?: "due" | "lost" | "earned"; action?: ReactNode; children: ReactNode };

/** One number on a white card inside a gray frame. With a share it also shows how much of the whole that is. */
export function Figure({ icon: FigureIcon, label, value, share, tone = "due", action, children }: FigureProps) {
  return (
    <section className="figure-card">
      <header><FigureIcon className="icon" /><h2>{label}</h2>{action}</header>
      <div>
        <strong>{value}</strong>
        <p>{children}</p>
        {share !== undefined && <ShareBar share={share} tone={tone} />}
      </div>
    </section>
  );
}

/** Minus, count, plus: change the cases of one item. Suppliers sell full layers, so their step is larger. */
export function Stepper({ qty, name, step = 1, onQty }: { qty: number; name: string; step?: number; onQty: (qty: number) => void }) {
  return (
    <span className="stepper" role="group" aria-label={`Cases of ${name}`}>
      <button type="button" onClick={() => onQty(qty - step)} aria-label={`${step === 1 ? "One case" : `${step} cases`} less`}><Minus className="icon" /></button>
      <span>{qty}</span>
      <button type="button" onClick={() => onQty(qty + step)} aria-label={`${step === 1 ? "One case" : `${step} cases`} more`}><Plus className="icon" /></button>
    </span>
  );
}

/** A panel over the right side of the screen. Mount it to open; Escape, the cross and a click outside close it. */
export function Drawer({ title, note, onClose, footer, children }: { title: string; note: ReactNode; onClose: () => void; footer?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);

  return (
    <dialog ref={ref} className="drawer" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="drawer-inner">
        <header>
          <div>
            <h2>{title}</h2>
            <p>{note}</p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X className="icon" /></button>
        </header>
        <div className="drawer-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </dialog>
  );
}

export function Questions({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="asks">
      <b>{title}</b>
      <ul>{items.map((q) => <li key={q}>{q}</li>)}</ul>
    </div>
  );
}

/** POST or PATCH JSON and return the parsed reply, throwing the server's error message. */
export async function sendJson<T>(url: string, method: "POST" | "PATCH", body: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Something went wrong");
  return data as T;
}

/** One quiet line under an AI result: how long it took and what it cost. */
export function AiCost({ usage }: { usage: AiUsage }) {
  const tokens = (usage.inputTokens + usage.outputTokens).toLocaleString("en-US");
  const cost = usage.costUsd < 0.01 ? "under 1¢" : `$${usage.costUsd.toFixed(2)}`;
  return <p className="ai-cost">Claude, {(usage.ms / 1000).toFixed(1)} s, {tokens} tokens, {cost}</p>;
}
