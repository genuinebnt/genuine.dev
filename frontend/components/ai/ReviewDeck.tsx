"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { answered, leaningTo, putOff, verdictForKey, verdictOf, type Verdict } from "../../lib/agent/deck";

/** One proposal in the deck: what it is, the words that go and replace them, and the facts behind it for the flip. */
export type DeckCard = {
  id: string;
  kicker: string;
  title: string;
  old?: string;
  next?: string;
  effect?: string;
  /** The back of the card (M280): the facts the assistant used, and a way to the run. */
  why: ReactNode;
};

const STAMP: Record<Verdict, string> = { apply: "APPLY", dismiss: "DISMISS", later: "LATER" };

/**
 * Many proposals as a stack (board 28, M279). Swipe right to apply, left to dismiss, up to look again later; on a keyboard the
 * arrow keys do the same and the three buttons underneath say so. "Why?" flips the top card to the facts behind it (M280).
 * The count left sits on top. Answering is the caller's: `onVerdict` applies or dismisses, and a failed answer leaves the card.
 */
export default function ReviewDeck({
  cards,
  onVerdict,
  busy = false,
}: {
  cards: DeckCard[];
  onVerdict: (id: string, verdict: "apply" | "dismiss") => Promise<boolean> | boolean;
  busy?: boolean;
}) {
  const [order, setOrder] = useState<string[]>(() => cards.map((card) => card.id));
  const [flipped, setFlipped] = useState(false);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const [leaving, setLeaving] = useState<Verdict | null>(null);
  const start = useRef<{ x: number; y: number; at: number; id: number } | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const deck = useRef<HTMLDivElement>(null);

  // New proposals join at the back; answered ones leave wherever they are.
  const shown = useMemo(() => {
    const known = new Set(cards.map((card) => card.id));
    const kept = order.filter((id) => known.has(id));
    const added = cards.map((card) => card.id).filter((id) => !kept.includes(id));
    return [...kept, ...added];
  }, [cards, order]);
  const byId = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  const current = byId.get(shown[0] ?? "");

  useEffect(() => setFlipped(false), [current?.id]);

  const decide = async (verdict: Verdict) => {
    if (!current || busy || leaving) return;
    setDrag(null);
    if (verdict === "later") {
      setLeaving("later");
      window.setTimeout(() => {
        setOrder(putOff(shown));
        setLeaving(null);
      }, 160);
      return;
    }
    setLeaving(verdict);
    const ok = await onVerdict(current.id, verdict);
    if (ok) setOrder(answered(shown, current.id));
    setLeaving(null);
  };

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (flipped || busy || leaving || (event.target as HTMLElement).closest("button, a")) return;
    start.current = { x: event.clientX, y: event.clientY, at: event.timeStamp, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    if (!from || from.id !== event.pointerId) return;
    setDrag({ dx: event.clientX - from.x, dy: Math.min(0, event.clientY - from.y) });
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    start.current = null;
    if (!from || from.id !== event.pointerId) return;
    const verdict = verdictOf(event.clientX - from.x, Math.min(0, event.clientY - from.y), event.timeStamp - from.at, top.current?.offsetWidth ?? 300);
    if (verdict) void decide(verdict);
    else setDrag(null);
  };
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button, a")) return;
    const verdict = verdictForKey(event.key);
    if (!verdict) return;
    event.preventDefault();
    void decide(verdict);
  };

  if (!current) return null;
  const lean = leaving ?? (drag ? leaningTo(drag.dx, drag.dy) : null);
  const style = leaving
    ? undefined
    : drag
      ? { transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(${drag.dx / 24}deg)`, transition: "none" }
      : undefined;

  return (
    <div className="ag-rd" ref={deck} onKeyDown={key}>
      <div className="ag-rd-count" aria-live="polite">
        {shown.length} left to review
      </div>
      <div className="ag-rd-stack" data-tile="review-deck" tabIndex={0} aria-label={`Proposal 1 of ${shown.length}. Arrow right applies, left dismisses, up looks again later.`}>
        {shown.slice(1, 3).reverse().map((id, index, rest) => (
          <div key={id} className={`ag-rd-card behind b${rest.length - index}`} aria-hidden="true">
            <span className="k">{byId.get(id)?.kicker}</span>
            <b>{byId.get(id)?.title}</b>
          </div>
        ))}
        <div
          ref={top}
          className={`ag-rd-card top${flipped ? " flipped" : ""}${leaving ? ` out ${leaving}` : ""}${drag ? " dragging" : ""}`}
          style={style}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => {
            start.current = null;
            setDrag(null);
          }}
        >
          <div className="face front" aria-hidden={flipped}>
            <span className="k">{`${current.kicker} · 1 of ${shown.length}`}</span>
            <b>{current.title}</b>
            {current.old && <span className="old">{current.old}</span>}
            {current.next && <span className="new">{current.next}</span>}
            {current.effect && <span className="eff">{current.effect}</span>}
            <button type="button" className="k-btn xs why" onClick={() => setFlipped(true)} tabIndex={flipped ? -1 : 0}>
              Why?
            </button>
            {lean && <span className={`stamp ${lean}`}>{STAMP[lean]}</span>}
          </div>
          <div className="face back" aria-hidden={!flipped} inert={!flipped}>
            <span className="k">The facts it used</span>
            <div className="why-body">{current.why}</div>
            <button type="button" className="k-btn xs why" onClick={() => setFlipped(false)}>
              Back
            </button>
          </div>
        </div>
      </div>
      <div className="ag-rd-keys" role="group" aria-label="Answer this proposal">
        <button type="button" disabled={busy || leaving !== null} onClick={() => void decide("dismiss")}>
          ← dismiss
        </button>
        <button type="button" disabled={busy || leaving !== null || shown.length < 2} onClick={() => void decide("later")}>
          ↑ later
        </button>
        <button type="button" className="go" disabled={busy || leaving !== null} onClick={() => void decide("apply")}>
          apply →
        </button>
      </div>
    </div>
  );
}
