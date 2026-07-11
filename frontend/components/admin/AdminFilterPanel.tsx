"use client";

import { useState } from "react";
import { RailToggle } from "../ui/RailToggle";
import { TagChipRow } from "../ui/TagChipRow";
import type { AdminFilter } from "../../lib/adminDocs";

export type AdminStats = {
  total: number;
  published: number;
  drafts: number;
  scheduled: number;
  projects: number;
  pages: number;
};

type Props = {
  variant: "toprow" | "sidebar";
  stats: AdminStats;
  activeFilter: AdminFilter;
  activeTag: string | null;
  tagsInUse: string[];
  onFilterChange: (filter: AdminFilter) => void;
  onTagChange: (tag: string | null) => void;
};

const STATUS_FILTERS: { filter: AdminFilter; label: string; dotClass?: string }[] = [
  { filter: "all", label: "all" },
  { filter: "published", label: "published", dotClass: "published" },
  { filter: "drafts", label: "drafts", dotClass: "draft" },
  { filter: "scheduled", label: "scheduled", dotClass: "scheduled" },
];

// Each kind adopts the same theme slot as its public section (see Nav.tsx), so the
// admin list reads consistently with the rest of the site.
const KIND_FILTERS: { filter: AdminFilter; label: string; tint: string }[] = [
  { filter: "posts", label: "posts", tint: "var(--blue)" },
  { filter: "projects", label: "projects", tint: "var(--green)" },
  { filter: "pages", label: "pages", tint: "var(--warn)" },
];

function statForFilter(filter: AdminFilter, stats: AdminStats): number {
  switch (filter) {
    case "published":
      return stats.published;
    case "drafts":
      return stats.drafts;
    case "scheduled":
      return stats.scheduled;
    case "projects":
      return stats.projects;
    case "pages":
      return stats.pages;
    case "posts":
      return stats.total - stats.projects - stats.pages;
    default:
      return stats.total;
  }
}

function TopRowFilters({
  stats,
  activeFilter,
  activeTag,
  tagsInUse,
  onFilterChange,
  onTagChange,
}: Omit<Props, "variant">) {
  const statCards: { filter: AdminFilter; value: number; valueClass: string; label: string; tint?: string }[] = [
    { filter: "published", value: stats.published, valueClass: "acc", label: "published" },
    { filter: "drafts", value: stats.drafts, valueClass: "warn", label: "drafts" },
    { filter: "scheduled", value: stats.scheduled, valueClass: "blue", label: "scheduled" },
    { filter: "all", value: stats.total, valueClass: "", label: "total docs" },
    { filter: "projects", value: stats.projects, valueClass: "", label: "projects", tint: "var(--green)" },
    { filter: "pages", value: stats.pages, valueClass: "", label: "pages", tint: "var(--warn)" },
  ];

  return (
    <>
      <div className="stat-cards">
        {statCards.map((card) => (
          <button
            key={card.filter}
            type="button"
            className={`scard clickable${activeFilter === card.filter ? " active" : ""}`}
            onClick={() => onFilterChange(card.filter)}
          >
            <div className={`sc-val ${card.valueClass}`.trim()} style={card.tint ? { color: card.tint } : undefined}>
              {card.value}
            </div>
            <div className="sc-lab">{card.label}</div>
          </button>
        ))}
      </div>

      <TagChipRow
        tags={tagsInUse.map((tag) => ({ tag }))}
        active={activeTag}
        onToggle={onTagChange}
      />
    </>
  );
}

function SidebarFilters({
  stats,
  activeFilter,
  activeTag,
  tagsInUse,
  onFilterChange,
  onTagChange,
}: Omit<Props, "variant">) {
  return (
    <div className="filter-col">
      <RailToggle storageKey="rail-admin-filters" label="filters" />
      <div className="fc-header">
        <div className="fc-eyebrow">Admin</div>
        <div className="fc-title">Content</div>
      </div>
      <div className="fc-body">
        <div className="filter-section">
          <div className="fs-h">status</div>
          {STATUS_FILTERS.map(({ filter, label, dotClass }) => (
            <div
              key={filter}
              className={`filter-item${activeFilter === filter && !activeTag ? " wri-active" : ""}`}
              onClick={() => onFilterChange(filter)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onFilterChange(filter);
                }
              }}
              role="button"
              tabIndex={0}
            >
              <span
                className={`fi-dot${dotClass ? ` status-dot ${dotClass}` : ""}`}
                style={!dotClass ? { background: "var(--muted)" } : undefined}
              />
              <span className="fi-label">{label}</span>
              <span className="fi-count">{statForFilter(filter, stats)}</span>
            </div>
          ))}
        </div>

        <div className="filter-section">
          <div className="fs-h">kind</div>
          {KIND_FILTERS.map(({ filter, label, tint }) => (
            <div
              key={filter}
              className={`filter-item${activeFilter === filter && !activeTag ? " wri-active" : ""}`}
              onClick={() => onFilterChange(filter)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onFilterChange(filter);
                }
              }}
              role="button"
              tabIndex={0}
            >
              <span className="fi-dot" style={{ background: tint }} />
              <span className="fi-label">{label}</span>
              <span className="fi-count">{statForFilter(filter, stats)}</span>
            </div>
          ))}
        </div>

        <SidebarTags tagsInUse={tagsInUse} activeTag={activeTag} onTagChange={onTagChange} />
      </div>
    </div>
  );
}

/** Tags shown in the rail before the list collapses behind a "show all" row. */
const SIDEBAR_TAG_LIMIT = 10;

/**
 * The rail's tag list. Bounded, because an author with a hundred tags would otherwise
 * bury the status and kind sections under an endless scroll.
 */
function SidebarTags({
  tagsInUse,
  activeTag,
  onTagChange,
}: Pick<Props, "tagsInUse" | "activeTag" | "onTagChange">) {
  const [showAll, setShowAll] = useState(false);

  if (tagsInUse.length === 0) return null;

  const hidden = tagsInUse.length - SIDEBAR_TAG_LIMIT;
  const head = tagsInUse.slice(0, SIDEBAR_TAG_LIMIT);
  // Keep the active tag reachable even when it lives in the collapsed tail.
  const pinned = activeTag && tagsInUse.includes(activeTag) && !head.includes(activeTag) ? [activeTag] : [];
  const visible = showAll || hidden <= 0 ? tagsInUse : [...head, ...pinned];

  return (
    <div className="filter-section">
      <div className="fs-h">tags</div>
      {visible.map((tag) => (
        <div
          key={tag}
          className={`filter-item${activeTag === tag ? " wri-active" : ""}`}
          onClick={() => onTagChange(activeTag === tag ? null : tag)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onTagChange(activeTag === tag ? null : tag);
            }
          }}
          role="button"
          tabIndex={0}
        >
          <span className="fi-dot" style={{ background: "var(--faint)" }} />
          <span className="fi-label">{tag}</span>
        </div>
      ))}
      {hidden > 0 && (
        <button type="button" className="fi-more" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
          {showAll ? "show less" : `show all ${tagsInUse.length}`}
        </button>
      )}
    </div>
  );
}

/** Shared admin list filters — stat cards + chips (top row) or sidebar rail. */
export default function AdminFilterPanel({ variant, ...props }: Props) {
  if (variant === "sidebar") return <SidebarFilters {...props} />;
  return <TopRowFilters {...props} />;
}
