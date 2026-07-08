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

const HeartPath = "M12 20.5 4.2 12.9a4.6 4.6 0 0 1 6.5-6.5l1.3 1.3 1.3-1.3a4.6 4.6 0 0 1 6.5 6.5L12 20.5Z";

export default function Reactions({ slug }: { slug: string }) {
  const [summary, setSummary] = useState<ReactionSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [burst, setBurst] = useState(0); // bump to replay the burst animation

  useEffect(() => {
    getReactions(slug, reactorId())
      .then(setSummary)
      .catch(() => setSummary({ counts: {}, mine: [] }));
  }, [slug]);

  async function like() {
    if (busy) return;
    setBusy(true);
    const wasLiked = summary?.mine.includes(LIKE_KIND) ?? false;
    if (!wasLiked) setBurst((b) => b + 1); // only burst when adding a like
    // Optimistic toggle so it feels instant.
    setSummary((prev) => {
      if (!prev) return prev;
      const next = (prev.counts[LIKE_KIND] ?? 0) + (wasLiked ? -1 : 1);
      const counts: Record<string, number> = next > 0 ? { [LIKE_KIND]: next } : {};
      return { counts, mine: wasLiked ? [] : [LIKE_KIND] };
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
    <div className="like-fab-wrap">
      <button
        type="button"
        className={`like-fab${liked ? " liked" : ""}`}
        onClick={like}
        aria-pressed={liked}
        aria-label={liked ? "Unlike this post" : "Like this post"}
        title={liked ? "Liked" : "Like this post"}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d={HeartPath}
            fill={liked ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
        {count > 0 && <span className="like-fab-count">{count}</span>}
        {burst > 0 && (
          <span key={burst} className="like-burst" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <svg key={i} viewBox="0 0 24 24" style={{ ["--i" as string]: i }}>
                <path d={HeartPath} fill="currentColor" />
              </svg>
            ))}
          </span>
        )}
      </button>
    </div>
  );
}
