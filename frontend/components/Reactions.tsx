"use client";

import { useEffect, useState } from "react";
import {
  LIKE_KIND,
  getReactions,
  toggleReaction,
  type ReactionSummary,
} from "../lib/api";

/** Stable, non-identifying id so a visitor's like persists + can be toggled. */
function reactorId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem("reactorId");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("reactorId", id);
  }
  return id;
}

export default function Reactions({ slug }: { slug: string }) {
  const [summary, setSummary] = useState<ReactionSummary | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getReactions(slug, reactorId())
      .then(setSummary)
      .catch(() => setSummary({ counts: {}, mine: [] }));
  }, [slug]);

  async function like() {
    if (busy) return;
    setBusy(true);
    // Optimistic toggle so it feels instant.
    setSummary((prev) => {
      if (!prev) return prev;
      const has = prev.mine.includes(LIKE_KIND);
      const next = (prev.counts[LIKE_KIND] ?? 0) + (has ? -1 : 1);
      const counts: Record<string, number> = next > 0 ? { [LIKE_KIND]: next } : {};
      return { counts, mine: has ? [] : [LIKE_KIND] };
    });
    try {
      setSummary(await toggleReaction(slug, LIKE_KIND, reactorId()));
    } catch {
      setSummary(await getReactions(slug, reactorId()).catch(() => summary!));
    } finally {
      setBusy(false);
    }
  }

  if (!summary) return null;

  const count = summary.counts[LIKE_KIND] ?? 0;
  const liked = summary.mine.includes(LIKE_KIND);

  return (
    <div className="reactions" aria-label="Like this post">
      <button
        type="button"
        className={`like${liked ? " liked" : ""}`}
        onClick={like}
        aria-pressed={liked}
        title={liked ? "Unlike" : "Like"}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M12 20.5 4.2 12.9a4.6 4.6 0 0 1 6.5-6.5l1.3 1.3 1.3-1.3a4.6 4.6 0 0 1 6.5 6.5L12 20.5Z"
            fill={liked ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
        {count > 0 && <span className="like-count">{count}</span>}
      </button>
    </div>
  );
}
