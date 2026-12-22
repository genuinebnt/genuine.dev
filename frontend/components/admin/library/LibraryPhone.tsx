"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import type { Shelves } from "../../../hooks/useShelves";
import ItemAssist from "../assistant/ItemAssist";
import {
  COLLECTIONS,
  COLLECTION_ORDER,
  IMAGES_HREF,
  TRASH_HREF,
  collectionCounts,
  phoneRowFacts,
  weekSummary,
  type Collection,
  type LibraryRow,
  type StatusFilter,
} from "../../../lib/library";
import type { AdminItem } from "../../../lib/admin/types";
import { Typeahead } from "../../ui/Typeahead";
import type { Suggestion } from "../../../lib/search/suggest";
import { useChangedMark } from "../../../hooks/useSiteChanges";

/**
 * The Library's phone layout (docs/redesign `Refresh13`, M52): one chip row, the "This week" card, then the rows.
 * One scroll region; the Collections rail and the four tiles of the desktop page are not drawn on a phone.
 */

const STATUS_CHIPS: { value: Exclude<StatusFilter, "all">; label: string }[] = [
  { value: "draft", label: "Drafts" },
  { value: "scheduled", label: "Scheduled" },
];

export function LibraryChips({
  items,
  collection,
  status,
  shelves,
  onStatus,
}: {
  items: AdminItem[];
  collection: Collection;
  status: StatusFilter;
  shelves: Shelves;
  onStatus: (status: StatusFilter) => void;
}) {
  const counts = collectionCounts(items);
  const statusCount = (value: string) => items.filter((item) => item.status === value).length;
  return (
    <nav className="lb-chiprow" aria-label="Library filters">
      {collection === "everything" ? (
        <button type="button" className={`k-chip${status === "all" ? " on" : ""}`} aria-pressed={status === "all"} onClick={() => onStatus("all")}>
          All <em>{counts.everything}</em>
        </button>
      ) : (
        <Link className="k-chip" href={COLLECTIONS.everything.href}>
          All <em>{counts.everything}</em>
        </Link>
      )}
      {STATUS_CHIPS.map((chip) => (
        <button key={chip.value} type="button" className={`k-chip${status === chip.value ? " on" : ""}`} aria-pressed={status === chip.value} onClick={() => onStatus(status === chip.value ? "all" : chip.value)}>
          {chip.label} <em>{statusCount(chip.value)}</em>
        </button>
      ))}
      {COLLECTION_ORDER.filter((id) => id !== "everything").map((id) => (
        <Link key={id} className={`k-chip${id === collection ? " on" : ""}`} href={COLLECTIONS[id].href} aria-current={id === collection ? "page" : undefined}>
          {COLLECTIONS[id].label} <em>{counts[id]}</em>
        </Link>
      ))}
      <Link className="k-chip" href={IMAGES_HREF}>
        Images <em>{shelves.images?.length}</em>
      </Link>
      <Link className="k-chip" href={TRASH_HREF}>
        Trash <em>{shelves.trash?.length}</em>
      </Link>
    </nav>
  );
}

/** The search field under the chip row (owner R40): the same typeahead as the desktop bar, at the phone's 16px. */
export function LibrarySearch({ query, onQuery, suggestions }: { query: string; onQuery: (query: string) => void; suggestions: Suggestion[] }) {
  return (
    <label className="lb-search" data-tile="library-search">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5 14 14" />
      </svg>
      <Typeahead value={query} onChange={onQuery} items={suggestions} recentScope="library" placeholder="Title, slug, topic or tag…" aria-label="Search the library" />
    </label>
  );
}

export function WeekCard({ rows, now }: { rows: LibraryRow[]; now: Date }) {
  const week = weekSummary(rows, now);
  const hasDraft = week.drafts.count > 0;
  return (
    <section className="lb-week" data-tile="library-week" aria-label="This week">
      <div className="h">
        <span>This week</span>
        <span>{week.range}</span>
      </div>
      <div className="r">
        <span className="lb-dot" style={{ "--c": "var(--grn)" } as CSSProperties} />
        {`${week.published.count} published`}
        {week.published.count > 0 && <small>{week.published.reads.toLocaleString("en-US")} reads</small>}
      </div>
      {hasDraft && (
        <div className="r">
          <span className="lb-dot" style={{ "--c": "var(--warn)" } as CSSProperties} />
          {`${week.drafts.count} ${week.drafts.count === 1 ? "draft" : "drafts"} in progress`}
          {week.drafts.latestTitle && <small>{week.drafts.latestTitle}</small>}
        </div>
      )}
    </section>
  );
}

export function PhoneRows({ rows, bookTitles, now }: { rows: LibraryRow[]; bookTitles: Map<string, string>; now: Date }) {
  const changed = useChangedMark();
  if (rows.length === 0) return <p className="k-cap">No documents match. Pick another filter.</p>;
  return (
    <div className="lb-rows">
      {rows.map((row) => {
        const facts = phoneRowFacts(row, bookTitles, now);
        return (
          <div key={row.slug} className="lb-rw ag-host" {...changed(row.slug)}>
            <Link href={`/admin/edit/${row.slug}`} className="lb-r" data-tile="library-row">
              <b>{row.title}</b>
              <span className="n">{facts.figure}</span>
              <div className="m">
                <span className="k-tp" style={{ "--c": facts.color } as CSSProperties}>
                  {facts.label}
                </span>
                {facts.detail}
              </div>
            </Link>
            <ItemAssist item={{ kind: "document", id: row.slug }} title={row.title} />
          </div>
        );
      })}
    </div>
  );
}
