"use client";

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
  stats: AdminStats;
  activeFilter: AdminFilter;
  activeTag: string | null;
  tagsInUse: string[];
  onFilterChange: (filter: AdminFilter) => void;
  onTagChange: (tag: string | null) => void;
};

function TopRowFilters({
  stats,
  activeFilter,
  activeTag,
  tagsInUse,
  onFilterChange,
  onTagChange,
}: Props) {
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

export default TopRowFilters;
