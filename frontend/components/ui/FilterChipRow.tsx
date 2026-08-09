"use client";

import { useState } from "react";

/** One filter option. A `null` key is the "everything" chip, which can't be toggled off. */
export interface FilterItem {
  key: string | null;
  label: string;
  count: number;
}

/**
 * The primary filter row on an index page — what the stat squares used to be,
 * except each one now says what it filters by and the count rides along with it.
 *
 * Tags get their own row via `TagChipRow`; this one carries the single-valued
 * dimension (a post's topic, a project's status).
 */
export function FilterChipRow({
  items,
  active,
  onToggle,
  overflow = [],
}: {
  items: FilterItem[];
  active: string | null;
  onToggle: (next: string | null) => void;
  /** Facets folded behind a "+N more" chip, revealed in place when clicked. */
  overflow?: FilterItem[];
}) {
  const [showAll, setShowAll] = useState(false);
  if (items.length <= 1) return null;

  // An active facet from the tail stays pinned, so the current filter is never
  // hidden behind the chip that would reveal it.
  const tail = showAll ? overflow : overflow.filter((item) => item.key === active);
  const shown = [...items, ...tail];

  return (
    <div className="admin-filter-row filter-chip-row">
      {shown.map((item) => (
        <button
          key={item.key ?? "all"}
          type="button"
          className={`chip clickable${active === item.key ? " active" : ""}`}
          aria-pressed={active === item.key}
          onClick={() => onToggle(item.key === null || active === item.key ? null : item.key)}
        >
          {item.label}
          <span className="chip-count">{item.count}</span>
        </button>
      ))}
      {overflow.length > 0 && (
        <button
          type="button"
          className="chip clickable chip-more"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? "show less" : `+${overflow.length} more`}
        </button>
      )}
    </div>
  );
}
