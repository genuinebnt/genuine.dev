"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { useAiGate } from "../../../lib/ai/useAiGate";
import { adminLibraryBrief, type BriefCard } from "../../../lib/admin/client";

const CACHE_KEY = "library-brief";

const TAG_COLOR: Record<string, string> = { ready: "var(--grn)", stale: "var(--warn)", gap: "var(--fnc)" };

/** Reading and writing the cache must never break the card: storage can be blocked. */
function cachedCards(): BriefCard[] | null {
  try {
    const stored = sessionStorage.getItem(CACHE_KEY);
    return stored ? (JSON.parse(stored) as BriefCard[]) : null;
  } catch {
    return null;
  }
}

function cacheCards(cards: BriefCard[]) {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(cards));
  } catch {
    /* an uncached brief is only asked for again on the next visit */
  }
}

/**
 * The board's "This week" card, shown when AI is on. It is written once per browser session
 * and again on "refresh", since each write is a billed call; the shared gate keeps the
 * card (and the call) away while AI is off, paused or unconfigured.
 */
export default function LibraryBrief() {
  const router = useRouter();
  const gate = useAiGate("brief");
  const [cards, setCards] = useState<BriefCard[] | null>(null);
  const [writing, setWriting] = useState(false);

  const write = useCallback(() => {
    setWriting(true);
    adminLibraryBrief().then(
      (next) => {
        cacheCards(next);
        setCards(next);
        setWriting(false);
      },
      () => {
        setCards((current) => current ?? []);
        setWriting(false);
      },
    );
  }, []);

  useEffect(() => {
    if (!gate.ready) return;
    const cached = cachedCards();
    if (cached) setCards(cached);
    else write();
  }, [gate.ready, write]);

  if (!gate.ready || !cards || cards.length === 0) return null;
  return (
    <section className="k-ai-card" style={{ padding: "16px 18px" }}>
      <div className="h">
        <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
        </svg>
        This week
        <span style={{ flex: 1 }} />
        <button
          type="button"
          disabled={writing}
          onClick={write}
          style={{ color: "var(--dim)", font: "500 11px var(--mono)", letterSpacing: 0, textTransform: "none" }}
        >
          {writing ? "writing…" : "refresh"}
        </button>
      </div>
      <div className="k-brief-cards">
        {cards.map((card, index) => (
          <div key={`${card.title}-${index}`} className="ly-it" style={{ "--c": TAG_COLOR[card.tag] ?? "var(--vio)" } as CSSProperties}>
            <div className="ly-itt">
              <h5>{card.title}</h5>
              <span>{card.tag}</span>
            </div>
            <p>{card.text}</p>
            <div className="k-ai-acts">
              <button
                type="button"
                className={index === 0 ? "go" : undefined}
                onClick={() => router.push(card.slug ? `/admin/edit/${card.slug}` : "/admin/new")}
              >
                {card.action}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
