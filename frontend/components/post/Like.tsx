"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { LIKE_KIND, getReactions, toggleReaction } from "../../lib/api";
import { isTyping } from "../../lib/shortcuts";

/** Stable, non-identifying id so a visitor's like persists and can be taken back. */
function reactorId(): string {
  let id = localStorage.getItem("reactorId");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("reactorId", id);
  }
  return id;
}

type LikeState = { count: number; liked: boolean; toggle: () => void };

const LikeContext = createContext<LikeState>({ count: 0, liked: false, toggle: () => {} });

/** One like per reader per post; the count in the article head and the end bar's button share it. */
export function LikeProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const [count, setCount] = useState(0);
  const [liked, setLiked] = useState(false);
  const [busy, setBusy] = useState(false);

  const apply = useCallback((summary: { counts: Record<string, number>; mine: string[] }) => {
    setCount(summary.counts[LIKE_KIND] ?? 0);
    setLiked(summary.mine.includes(LIKE_KIND));
  }, []);

  useEffect(() => {
    getReactions(slug, reactorId()).then(apply).catch(() => {});
  }, [slug, apply]);

  const toggle = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    // Optimistic, so the heart answers the click at once.
    setLiked(!liked);
    setCount((c) => c + (liked ? -1 : 1));
    try {
      apply(await toggleReaction(slug, LIKE_KIND, reactorId()));
    } catch {
      setLiked(liked);
      setCount((c) => c + (liked ? 1 : -1));
    } finally {
      setBusy(false);
    }
  }, [busy, liked, slug, apply]);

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

  return <LikeContext.Provider value={{ count, liked, toggle }}>{children}</LikeContext.Provider>;
}

export function LikeCount() {
  const { count } = useContext(LikeContext);
  return <span>♥ {count}</span>;
}

export function LikeButton() {
  const { count, liked, toggle } = useContext(LikeContext);
  return (
    <button className={`like${liked ? " on" : ""}`} type="button" onClick={toggle} aria-pressed={liked}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 13.5S2 10 2 6a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 4-6 7.5-6 7.5z" />
      </svg>
      {liked ? "Liked" : "Like"}
      <em>· {count}</em>
    </button>
  );
}
