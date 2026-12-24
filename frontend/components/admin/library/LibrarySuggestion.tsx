"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname, useRouter } from "next/navigation";
import IconButton from "../../ui/IconButton";
import { detectorLabel, GOOD_TO_KNOW, leadsHere, seenInsight, type AgentInsight } from "../../../lib/admin/insights";
import { useAgentInsights } from "../../../lib/admin/useAgentInsights";

/** How long the old suggestion fades out before the next one fades in (board 23: swap at the same height). */
const SWAP_MS = 180;

const SEVERITY_COLOR: Record<AgentInsight["severity"], string> = { calm: "var(--vio)", note: "var(--grn)", warn: "var(--warn)", act: "var(--bad)" };

/**
 * The Library's suggestion card (docs/redesign `Refresh23` M141, fed by the insights engine on board 38): one card
 * at a time from the `library` surface, round and round. The sentences come from rules over your own documents, so the
 * card works with the assistant off. ↻ shows the next one. "Not now" sets one aside while another waits to take its place;
 * the last ones only make way for the next, so the card is always there.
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
  const place = deck.length > 0 ? position % deck.length : 0;
  const card = deck.at(place);

  useEffect(() => () => window.clearTimeout(swapTimer.current), []);

  // A card counts as shown when it is the one on screen.
  const shownKey = card?.state === "new" ? card.key : null;
  useEffect(() => {
    if (shownKey) void seenInsight(shownKey).catch(() => undefined);
  }, [shownKey]);

  /** Fades the current text out, runs `change` at the dip, then fades the next text in at the same height. */
  const swap = useCallback((change: () => void | Promise<void>) => {
    setFading(true);
    window.clearTimeout(swapTimer.current);
    swapTimer.current = window.setTimeout(async () => {
      await change();
      setFading(false);
    }, SWAP_MS);
  }, []);

  if (state.mode === "checking") return <PlaceKept />;
  if (state.mode === "reader" || !card) return null;
  const { spare } = state.data;

  const next = () => setPosition(place + 1);

  function showNext() {
    setTurns((n) => n + 1);
    swap(next);
  }

  function open(action: NonNullable<AgentInsight["action"]>) {
    void answer(card!, "acted");
    router.push(action.href);
  }

  return (
    <section className="lb-sug" data-tile="library-suggestion" style={{ "--c": SEVERITY_COLOR[card.severity] } as CSSProperties} aria-label="Suggestion">
      <div className="lb-sug-hd">
        <span>✦ {card.severity === "calm" ? GOOD_TO_KNOW : "Suggestion"}</span>
        <span className="lb-sug-k">· {detectorLabel(card.detector).toUpperCase()}</span>
        <span className="lb-sug-sp" />
        <span className="lb-sug-n">{place + 1} of {deck.length}</span>
        {deck.length > 1 && (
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
        <h4>{card.headline}</h4>
        <p>{card.body}</p>
      </div>
      <div className="lb-sug-acts">
        {card.action && !leadsHere(card.action.href, pathname) && (
          <button type="button" className="lb-sug-btn go" onClick={() => open(card.action!)}>
            {card.action.label}
          </button>
        )}
        {deck.length > 1 && (
          <button type="button" className="lb-sug-btn" disabled={fading} onClick={() => swap(spare > 0 ? () => answer(card, "dismiss") : next)}>
            Not now
          </button>
        )}
      </div>
    </section>
  );
}

/** The card's own lines with nothing in them yet, so the list below does not move when the suggestion arrives. */
function PlaceKept() {
  return (
    <section className="lb-sug" aria-hidden="true">
      <div className="lb-sug-hd">
        <span>✦ Suggestion</span>
      </div>
      <div className="lb-sug-sw">
        <h4>&nbsp;</h4>
        <p>&nbsp;</p>
      </div>
      <div className="lb-sug-acts">
        <span className="lb-sug-btn out">&nbsp;</span>
      </div>
    </section>
  );
}
