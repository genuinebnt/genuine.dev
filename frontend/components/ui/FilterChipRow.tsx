"use client";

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
}: {
  items: FilterItem[];
  active: string | null;
  onToggle: (next: string | null) => void;
}) {
  if (items.length <= 1) return null;

  return (
    <div className="admin-filter-row filter-chip-row">
      {items.map((item) => (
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
    </div>
  );
}
