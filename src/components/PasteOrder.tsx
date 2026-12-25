"use client";

import { useState } from "react";
import { ArrowLeft, Check, MessageSquareText, Search } from "lucide-react";
import type { AiUsage } from "@/lib/ai";
import { SAMPLE_MESSAGE } from "@/lib/order-text";
import type { DraftLine } from "@/lib/reorder";
import { AiCost, Questions, Drawer, sendJson } from "./ui";

type Reply = { draft: DraftLine[]; changes: string[]; questions: string[]; unknown: string[]; usage?: AiUsage; example: boolean };

/** Paste a text or email order; Claude turns it into a cart the buyer reviews before it replaces the current one. */
export function PasteOrder({ onClose, onUse }: { onClose: () => void; onUse: (draft: DraftLine[]) => void }) {
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState<Reply | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function read() {
    setBusy(true);
    setError(null);
    try {
      setReply(await sendJson<Reply>("/api/cart-from-text", "POST", { message: message.trim() }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const footer = !reply ? (
    <>
      <button className="button" onClick={() => setMessage(SAMPLE_MESSAGE)} disabled={busy}><MessageSquareText className="icon" />Use the sample</button>
      <button className="button button-main" onClick={read} disabled={busy || message.trim().length < 10}><Search className="icon" />{busy ? "Reading…" : "Read message"}</button>
    </>
  ) : (
    <>
      <button className="button" onClick={() => setReply(null)}><ArrowLeft className="icon" />Back</button>
      <button className="button button-main" onClick={() => onUse(reply.draft)}><Check className="icon" />Use this cart</button>
    </>
  );

  return (
    <Drawer title="Paste a text order" note="A text or an email, the way you would send it to your rep. Nothing is ordered until you send it." onClose={onClose} footer={footer}>
      {!reply ? (
        <>
          <textarea className="message" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Same as last week but 2 more cases of gloves, no bleach…" aria-label="Order message" />
          {error && <p className="error" role="alert">{error}</p>}
        </>
      ) : (
        <>
          <div>
            <b>Changes against your last order</b>
            {reply.changes.length ? <ul className="changes">{reply.changes.map((c) => <li key={c}>{c}</li>)}</ul> : <p className="quiet">Same as last time.</p>}
          </div>
          {reply.questions.length > 0 && <Questions title="Check with you" items={reply.questions} />}
          {reply.unknown.length > 0 && <p className="quiet">Left out {reply.unknown.join(", ")}: not in the catalog.</p>}
          <p className="quiet">Prices and stock are checked on the order screen, as for any order.</p>
          {reply.usage && <AiCost usage={reply.usage} />}
          {reply.example && <p className="ai-cost">Example result. Claude is off right now, so this is what it reads from the sample message.</p>}
        </>
      )}
    </Drawer>
  );
}
