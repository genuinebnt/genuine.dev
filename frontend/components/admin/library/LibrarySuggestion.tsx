"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import IconButton from "../../ui/IconButton";
import { useAiGate } from "../../../lib/ai/useAiGate";
import { adminLibraryBrief, type BriefCard } from "../../../lib/admin/client";

const CACHE_KEY = "library-brief";
const DISMISSED_KEY = "library-brief-dismissed";

/** How long the old suggestion fades out before the next one fades in (board 23: swap at the same height). */
const SWAP_MS = 180;

const TAG_COLOR: Record<string, string> = { ready: "var(--grn)", stale: "var(--warn)", gap: "var(--warn)" };

/** Reading and writing session storage must never break the card: storage can be blocked. */
function readSession<T>(key: string): T | null {
  try {
    const stored = sessionStorage.getItem(key);
    return stored ? (JSON.parse(stored) as T) : null;
  } catch {
    return null;
  }
}

function writeSession(key: string, value: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* an uncached suggestion is only asked for again on the next visit */
  }
}

const keyOf = (card: BriefCard) => `${card.title}|${card.slug ?? ""}`;

function withoutDismissed(cards: BriefCard[]): BriefCard[] {
  const dismissed = new Set(readSession<string[]>(DISMISSED_KEY) ?? []);
  return cards.filter((card) => !dismissed.has(keyOf(card)));
}

/**
 * The Library's suggestion card (docs/redesign `Refresh23`, M141): one suggestion at a time, written
 * once per browser session (each write is a billed call). The ↻ button shows the next one, "Not now"
 * drops this one for the session, and the shared gate keeps the card and the call away while AI is
 * off, paused or unconfigured.
 */
export default function LibrarySuggestion() {
  const router = useRouter();
  const gate = useAiGate("brief");
  const [deck, setDeck] = useState<BriefCard[] | null>(null);
  const [position, setPosition] = useState(0);
  const [turns, setTurns] = useState(0);
  const [fading, setFading] = useState(false);
  const swapTimer = useRef<number>(0);

  useEffect(() => {
    if (!gate.ready) return;
    const cached = readSession<BriefCard[]>(CACHE_KEY);
    if (cached) {
      setDeck(withoutDismissed(cached));
      return;
    }
    adminLibraryBrief().then(
      (cards) => {
        writeSession(CACHE_KEY, cards);
        setDeck(withoutDismissed(cards));
      },
      () => setDeck([]),
    );
  }, [gate.ready]);

  useEffect(() => () => window.clearTimeout(swapTimer.current), []);

  /** Fades the current text out, runs `change` at the dip, then fades the next text in at the same height. */
  const swap = useCallback((change: () => void) => {
    setFading(true);
    window.clearTimeout(swapTimer.current);
    swapTimer.current = window.setTimeout(() => {
      change();
      setFading(false);
    }, SWAP_MS);
  }, []);

  if (!gate.ready || !deck || deck.length === 0) return null;

  const done = position >= deck.length;
  const card = done ? null : deck[position];
  const color = card ? (TAG_COLOR[card.tag] ?? "var(--vio)") : "var(--vio)";

  function showNext() {
    setTurns((n) => n + 1);
    swap(() => setPosition((p) => p + 1));
  }

  function dismiss() {
    if (!card || !deck) return;
    writeSession(DISMISSED_KEY, [...(readSession<string[]>(DISMISSED_KEY) ?? []), keyOf(card)]);
    swap(() => setPosition((p) => p + 1));
  }

  return (
    <section className="lb-sug" data-tile="library-suggestion" style={{ "--c": color } as CSSProperties} aria-label="Suggestion">
      <div className="lb-sug-hd">
        <span>✦ Suggestion</span>
        {card && <span className="lb-sug-k">· {card.tag.toUpperCase()}</span>}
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
            <h4>{card.title}</h4>
            <p>{card.text}</p>
          </>
        ) : (
          <p>That’s all for now.</p>
        )}
      </div>
      {card && (
        <div className="lb-sug-acts">
          <button type="button" className="lb-sug-btn go" onClick={() => router.push(card.slug ? `/admin/edit/${card.slug}` : "/admin/new")}>
            {card.action}
          </button>
          <button type="button" className="lb-sug-btn" onClick={dismiss}>
            Not now
          </button>
        </div>
      )}
    </section>
  );
}
