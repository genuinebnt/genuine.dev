"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import type { Shelves } from "../../../hooks/useShelves";
import ItemAssist from "../assistant/ItemAssist";
import { IMAGES_HREF, TRASH_HREF, phoneRowFacts, weekSummary, type LibraryRow, type StatusFilter } from "../../../lib/library";
import { DateTimeField } from "../../ui/DateTimeField";
import ScrollStrip from "../../ui/ScrollStrip";
import SwipeRow, { type SwipeAction } from "../../ui/SwipeRow";
import { Typeahead } from "../../ui/Typeahead";
import type { Suggestion } from "../../../lib/search/suggest";
import { useChangedMark } from "../../../hooks/useSiteChanges";
import { plural } from "../../../lib/plural";
import type { RowHandlers } from "./RowActions";
import RowSheet, { type RowSheetView } from "./RowSheet";
import LineIcon from "../../ui/LineIcon";

/**
 * The Library's phone layout (docs/redesign `Refresh13`, M52): one chip row, the search field, the "This week" card, then the
 * rows. One scroll region; the Collections rail and the four tiles of the desktop page are not drawn on a phone. The header's
 * tabs already switch between collections, so the chips say what of the one on screen is shown, and reach the two shelves
 * that have no tab.
 */

const STATUS_CHIPS: { value: Extract<StatusFilter, "all" | "draft" | "scheduled">; label: string }[] = [
  { value: "all", label: "All" },
  { value: "draft", label: "Drafts" },
  { value: "scheduled", label: "Scheduled" },
];

export function LibraryChips({ rows, status, shelves, onStatus }: { rows: LibraryRow[]; status: StatusFilter; shelves: Shelves; onStatus: (status: StatusFilter) => void }) {
  return (
    <nav aria-label="Library filters">
      <ScrollStrip selected={status} className="lb-chiprow">
        {STATUS_CHIPS.map(({ value, label }) => (
          <button key={value} type="button" className={`k-chip${status === value ? " on" : ""}`} aria-pressed={status === value} onClick={() => onStatus(value)}>
            {label} <em>{value === "all" ? rows.length : rows.filter((row) => row.status === value).length}</em>
          </button>
        ))}
        <Link className="k-chip" href={IMAGES_HREF}>
          Images <em>{shelves.images?.length}</em>
        </Link>
        <Link className="k-chip" href={TRASH_HREF}>
          Trash <em>{shelves.trash?.length}</em>
        </Link>
      </ScrollStrip>
    </nav>
  );
}

/** The search field under the chip row (owner R40): the same typeahead as the desktop bar, at the phone's 16px, with the date filter behind its button. */
export function LibrarySearch({ query, onQuery, since, onSince, suggestions }: { query: string; onQuery: (query: string) => void; since: string; onSince: (since: string) => void; suggestions: Suggestion[] }) {
  const [dateOpen, setDateOpen] = useState(false);
  // A date that filters is never out of sight.
  const dateShown = dateOpen || since !== "";
  return (
    <div className="lb-find">
      <div className="lb-find-row">
        <label className="lb-search" data-tile="library-search">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5 14 14" />
          </svg>
          <Typeahead value={query} onChange={onQuery} items={suggestions} recentScope="library" placeholder="Title, slug, topic or tag…" aria-label="Search the library" />
        </label>
        <button
          type="button"
          className={`lb-find-date${dateShown ? " on" : ""}`}
          aria-label="Filter by date"
          aria-expanded={dateShown}
          onClick={() => {
            if (dateShown) onSince("");
            setDateOpen(!dateShown);
          }}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="M2 4.5h12M4.5 8h7M7 11.5h2" />
          </svg>
        </button>
      </div>
      {dateShown && <DateTimeField compact dateOnly clearable className="lb-since" label="Changed since" ariaLabel="Changed since" example="10 dec" looking="back" value={since} onChange={onSince} />}
    </div>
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
          {`${plural(week.drafts.count, "draft")} in progress`}
          {week.drafts.latestTitle && <small>{week.drafts.latestTitle}</small>}
        </div>
      )}
    </section>
  );
}

/** What a swipe does to a row. A live document has nothing here: a slip of the finger never takes a page off the site. */
function swipes(row: LibraryRow, schedule: () => void, handlers: RowHandlers): { start?: SwipeAction; end?: SwipeAction } {
  if (row.status === "draft") return { start: { label: "Schedule", tone: "vio", run: schedule }, end: { label: "Move to Trash", tone: "bad", run: handlers.onDelete } };
  if (row.status === "scheduled") return { start: { label: "Reschedule", tone: "vio", run: schedule }, end: { label: "Unschedule", tone: "warn", run: () => handlers.onLifecycle("draft") } };
  return {};
}

export function PhoneRows({ rows, bookTitles, now, handlersOf }: { rows: LibraryRow[]; bookTitles: Map<string, string>; now: Date; handlersOf: (slug: string) => RowHandlers }) {
  const [open, setOpen] = useState<{ row: LibraryRow; view: RowSheetView } | null>(null);
  const changed = useChangedMark();
  if (rows.length === 0) return <p className="k-cap">No documents match. Pick another filter.</p>;
  return (
    <div className="lb-rows">
      {rows.map((row) => {
        const facts = phoneRowFacts(row, bookTitles, now);
        return (
          <SwipeRow key={row.slug} className="lb-rw" {...changed(row.slug)} {...swipes(row, () => setOpen({ row, view: "schedule" }), handlersOf(row.slug))}>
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
            <button type="button" className="lb-more" aria-haspopup="dialog" aria-label={`More for ${row.title}`} onClick={() => setOpen({ row, view: "menu" })}>
              <LineIcon name="more" />
            </button>
            <ItemAssist item={{ kind: "document", id: row.slug }} title={row.title} ask={false} />
          </SwipeRow>
        );
      })}
      <RowSheet open={open} onView={(view) => setOpen((current) => current && { ...current, view })} onClose={() => setOpen(null)} {...handlersOf(open?.row.slug ?? "")} />
    </div>
  );
}
