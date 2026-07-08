"use client";

import { useEffect, useState } from "react";
import {
  REACTION_KINDS,
  getReactions,
  toggleReaction,
  type ReactionSummary,
} from "../lib/api";

/** Stable, non-identifying id so a visitor's reactions persist + can be toggled. */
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

  async function react(kind: string) {
    if (busy) return;
    setBusy(true);
    // Optimistic toggle so it feels instant.
    setSummary((prev) => {
      if (!prev) return prev;
      const has = prev.mine.includes(kind);
      const counts = { ...prev.counts, [kind]: (prev.counts[kind] ?? 0) + (has ? -1 : 1) };
      if (counts[kind] <= 0) delete counts[kind];
      return {
        counts,
        mine: has ? prev.mine.filter((k) => k !== kind) : [...prev.mine, kind],
      };
    });
    try {
      setSummary(await toggleReaction(slug, kind, reactorId()));
    } catch {
      setSummary(await getReactions(slug, reactorId()).catch(() => summary!));
    } finally {
      setBusy(false);
    }
  }

  if (!summary) return null;

  return (
    <div className="reactions" aria-label="Reactions">
      <span className="reactions-label">Found this useful?</span>
      <div className="reactions-row">
        {REACTION_KINDS.map((kind) => {
          const count = summary.counts[kind] ?? 0;
          const mine = summary.mine.includes(kind);
          return (
            <button
              key={kind}
              type="button"
              className={`reaction${mine ? " reacted" : ""}`}
              onClick={() => react(kind)}
              aria-pressed={mine}
              title={mine ? "Remove reaction" : "React"}
            >
              <span className="reaction-emoji">{kind}</span>
              {count > 0 && <span className="reaction-count">{count}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
