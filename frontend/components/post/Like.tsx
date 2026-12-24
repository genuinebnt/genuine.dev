"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useOptimisticAction } from "../../hooks/useOptimisticAction";
import { LIKE_KIND, PICK_KINDS, getReactions, toggleReaction, type ReactionSummary } from "../../lib/api";
import { isTyping } from "../../lib/shortcuts";
import RefusedNote from "../ui/RefusedNote";

/** Stable, non-identifying id so a visitor's like persists and can be taken back. */
function reactorId(): string {
  let id = localStorage.getItem("reactorId");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("reactorId", id);
  }
  return id;
}

type LikeState = {
  count: number;
  liked: boolean;
  toggle: () => void;
  counts: Record<string, number>;
  mine: string[];
  pick: (kind: string) => void;
  /** Set when the server turned the last like or pick down; the count is already back. */
  refused: { retry: () => void; dismiss: () => void } | null;
};

const LikeContext = createContext<LikeState>({ count: 0, liked: false, toggle: () => {}, counts: {}, mine: [], pick: () => {}, refused: null });

/** Likes and picks are one item to the queue, so they apply and roll back in the order they were chosen. */
const REACTIONS = "reactions";

/** What a reader's choice does to the counts: a like toggles alone, the picks are one at a time. */
function afterChoosing(summary: ReactionSummary, kind: string): ReactionSummary {
  const had = summary.mine.includes(kind);
  const counts = { ...summary.counts };
  let mine = summary.mine;
  if (kind !== LIKE_KIND) {
    for (const other of mine.filter((k) => k !== LIKE_KIND && k !== kind)) counts[other] = (counts[other] ?? 1) - 1;
    mine = mine.filter((k) => k === LIKE_KIND);
  }
  counts[kind] = (counts[kind] ?? 0) + (had ? -1 : 1);
  return { counts, mine: had ? mine.filter((k) => k !== kind) : [...mine, kind] };
}

/** One like per reader per post, and one pick out of "useful / clear / made me think"; the article head, the end bar and the keys share them. */
export function LikeProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const [summary, setSummary] = useState<ReactionSummary>({ counts: {}, mine: [] });
  // What the screen shows now, and what it showed before the action in flight; actions run one at a time (lib/optimistic.ts), so one slot is enough.
  const shown = useRef(summary);
  useEffect(() => {
    shown.current = summary;
  });
  const summaryBefore = useRef(summary);

  useEffect(() => {
    getReactions(slug, reactorId()).then(setSummary).catch(() => {});
  }, [slug]);

  const choice = useOptimisticAction<string, ReactionSummary>({
    keyOf: () => REACTIONS,
    apply: (kind) => {
      summaryBefore.current = shown.current;
      setSummary(afterChoosing(shown.current, kind));
    },
    send: (kind) => toggleReaction(slug, kind, reactorId()),
    rollback: () => setSummary(summaryBefore.current),
    settle: setSummary,
  });
  const choose = choice.run;

  const toggle = useCallback(() => void choose(LIKE_KIND), [choose]);
  const pick = useCallback((kind: string) => void choose(kind), [choose]);
  const refusal = choice.refusalOf(REACTIONS);
  const refused = refusal ? { retry: () => void choice.retry(REACTIONS), dismiss: () => choice.dismiss(REACTIONS) } : null;
  const count = summary.counts[LIKE_KIND] ?? 0;
  const liked = summary.mine.includes(LIKE_KIND);

  // L likes, as on the shortcut sheet.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "l" || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      e.preventDefault();
      void toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return <LikeContext.Provider value={{ count, liked, toggle, counts: summary.counts, mine: summary.mine, pick, refused }}>{children}</LikeContext.Provider>;
}

export function LikeCount() {
  const { count } = useContext(LikeContext);
  return count > 0 && <span className="px-likes">♥ {count}</span>;
}

export function LikeButton() {
  const { count, liked, toggle } = useContext(LikeContext);
  return (
    <button className={`like${liked ? " on" : ""}`} type="button" onClick={toggle} aria-pressed={liked}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 13.5S2 10 2 6a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 4-6 7.5-6 7.5z" />
      </svg>
      {liked ? "Liked" : "Like"}
      {count > 0 && <em>· {count}</em>}
    </button>
  );
}

/** "Useful / Clear / Made me think": one pick per reader, counts only. A counter at zero says nothing, so it is not drawn. */
export function ReactionPicks() {
  const { counts, mine, pick, refused } = useContext(LikeContext);
  return (
    <>
      <div className="rx" role="group" aria-label="What did you think of it?">
        {PICK_KINDS.map(({ kind, label }) => {
          const on = mine.includes(kind);
          const count = counts[kind] ?? 0;
          return (
            <button key={kind} className={on ? "on" : undefined} type="button" aria-pressed={on} onClick={() => pick(kind)}>
              {label}
              {count > 0 && <em>· {count}</em>}
            </button>
          );
        })}
      </div>
      {refused && <RefusedNote onRetry={refused.retry} />}
    </>
  );
}
