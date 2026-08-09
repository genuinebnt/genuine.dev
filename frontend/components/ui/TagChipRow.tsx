"use client";

import { useMemo, useState } from "react";

/** A tag plus how many posts carry it. `count` is optional for callers that don't track it. */
export interface TagStat {
  tag: string;
  count?: number;
}

interface Props {
  tags: TagStat[];
  active: string | null;
  onToggle: (tag: string | null) => void;
  /** Tags shown before the row collapses behind a "show all" toggle. Six keeps
   *  this to a single line beside the topic row above it — the whole point of
   *  the header rework was that it stopped being a wall of chips. */
  limit?: number;
}

/**
 * Horizontal tag filter. The row is bounded: only the first `limit` tags render
 * until expanded, so a site with a hundred tags doesn't push the content off-screen.
 * Callers pass tags already ordered by whatever "most useful first" means to them.
 */
export function TagChipRow({ tags, active, onToggle, limit = 6 }: Props) {
  const [showAll, setShowAll] = useState(false);

  // An active tag from the collapsed tail stays pinned to the row, so the current
  // filter is never invisible.
  const visible = useMemo(() => {
    if (showAll || tags.length <= limit) return tags;
    const head = tags.slice(0, limit);
    if (active && !head.some((t) => t.tag === active)) {
      const pinned = tags.find((t) => t.tag === active);
      if (pinned) return [...head, pinned];
    }
    return head;
  }, [tags, active, showAll, limit]);

  if (tags.length === 0) return null;

  return (
    <div className="admin-filter-row">
      {visible.map(({ tag, count }) => (
        <button
          key={tag}
          type="button"
          className={`chip clickable${active === tag ? " active" : ""}`}
          onClick={() => onToggle(active === tag ? null : tag)}
        >
          {tag}
          {count !== undefined && <span className="chip-count">{count}</span>}
        </button>
      ))}
      {tags.length > limit && (
        <button
          type="button"
          className="chip clickable chip-more"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? "show less" : `+${tags.length - limit} more`}
        </button>
      )}
    </div>
  );
}
