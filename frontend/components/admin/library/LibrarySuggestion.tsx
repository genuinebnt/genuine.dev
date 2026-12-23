"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname, useRouter } from "next/navigation";
import IconButton from "../../ui/IconButton";
import { detectorLabel, leadsHere, seenInsight, type AgentInsight } from "../../../lib/admin/insights";
import { useAgentInsights } from "../../../lib/admin/useAgentInsights";

/** How long the old suggestion fades out before the next one fades in (board 23: swap at the same height). */
const SWAP_MS = 180;

const SEVERITY_COLOR: Record<AgentInsight["severity"], string> = { note: "var(--grn)", warn: "var(--warn)", act: "var(--bad)" };

/**
 * The Library's suggestion card (docs/redesign `Refresh23` M141, fed by the insights engine on board 38): one card
 * at a time from the `library` surface. The sentences come from rules over your own documents, so the card works with
 * the assistant off. ↻ shows the next one, "Not now" dismisses it for as long as it stays true.
 */
export default function LibrarySuggestion() {
  const router = useRouter();
  const pathname = usePathname();
  const { state, answer } = useAgentInsights("library");
  const [position, setPosition] = useState(0);
  const [turns, setTurns] = useState(0);
  const [fading, setFading] = useState(false);
  const swapTimer = useRef<number>(0);
  const deck = state.mode === "agent" ? state.data.insights : [];

  useEffect(() => () => window.clearTimeout(swapTimer.current), []);

  // A card counts as shown when it is the one on screen.
  const shownKey = deck[position]?.state === "new" ? deck[position].key : null;
  useEffect(() => {
    if (shownKey) void seenInsight(shownKey).catch(() => undefined);
  }, [shownKey]);

  /** Fades the current text out, runs `change` at the dip, then fades the next text in at the same height. */
  const swap = useCallback((change: () => void) => {
    setFading(true);
    window.clearTimeout(swapTimer.current);
    swapTimer.current = window.setTimeout(() => {
      change();
      setFading(false);
    }, SWAP_MS);
  }, []);

  if (state.mode !== "agent" || deck.length === 0) return null;

  const done = position >= deck.length;
  const card = done ? null : deck[position];
  const color = card ? SEVERITY_COLOR[card.severity] : "var(--vio)";

  function showNext() {
    setTurns((n) => n + 1);
    swap(() => setPosition((p) => p + 1));
  }

  function open() {
    if (!card?.action) return;
    void answer(card, "acted");
    router.push(card.action.href);
  }

  function notNow() {
    if (!card) return;
    // The next card slides into the same place, so the deck is not reloaded under the reader's eyes.
    swap(() => setPosition((p) => p + 1));
    void answer(card, "dismiss", { reload: false });
  }

  return (
    <section className="lb-sug" data-tile="library-suggestion" style={{ "--c": color } as CSSProperties} aria-label="Suggestion">
      <div className="lb-sug-hd">
        <span>✦ Suggestion</span>
        {card && <span className="lb-sug-k">· {detectorLabel(card.detector).toUpperCase()}</span>}
        <span className="lb-sug-sp" />
        {card && <span className="lb-sug-n">{position + 1} of {deck.length}</span>}
        {card && (
          <IconButton size="md" label="Show another suggestion" onClick={showNext}>
            <svg
              width="15"
              height="15"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
              style={{ transform: `rotate(${turns * 360}deg)` }}
            >
              <path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v3h-3" />
            </svg>
          </IconButton>
        )}
      </div>
      <div className={`lb-sug-sw${fading ? " out" : ""}`} aria-live="polite">
        {card ? (
          <>
            <h4>{card.headline}</h4>
            <p>{card.body}</p>
          </>
        ) : (
          <p>That’s all for now.</p>
        )}
      </div>
      {card && (
        <div className="lb-sug-acts">
          {card.action && !leadsHere(card.action.href, pathname) && (
            <button type="button" className="lb-sug-btn go" onClick={open}>
              {card.action.label}
            </button>
          )}
          <button type="button" className="lb-sug-btn" onClick={notNow}>
            Not now
          </button>
        </div>
      )}
    </section>
  );
}
