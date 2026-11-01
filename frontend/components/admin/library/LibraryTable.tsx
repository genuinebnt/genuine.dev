"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import type { DocStatus } from "../../../lib/lifecycle";
import {
  formatCount,
  relativeTime,
  rowSubtitle,
  STATUS_PILL,
  topicOf,
  type LibraryRow,
} from "../../../lib/library";
import { topicColor } from "../../../lib/topic";
import RowMenu from "./RowMenu";

export const LIBRARY_COLUMNS = "24px 94px minmax(0,1fr) 112px 92px 80px 28px";

/** The Library's list view: one row per document, selectable for the bulk bar. */
export default function LibraryTable({
  rows,
  now,
  bookTitles,
  selected,
  onToggle,
  onLifecycle,
  onDelete,
  onDuplicate,
}: {
  rows: LibraryRow[];
  now: Date;
  bookTitles: Map<string, string>;
  selected: Set<string>;
  onToggle: (slug: string) => void;
  onLifecycle: (slug: string, next: DocStatus, at?: string | null) => void;
  onDelete: (slug: string) => void;
  onDuplicate: (slug: string) => void;
}) {
  const columns = { gridTemplateColumns: LIBRARY_COLUMNS } as CSSProperties;
  return (
    <div className="k-tbl lb-tbl">
      <div className="k-tr th" style={columns}>
        <span />
        <span>Status</span>
        <span>Title</span>
        <span>Topic</span>
        <span>Updated</span>
        <span style={{ textAlign: "right" }}>Views</span>
        <span />
      </div>
      {rows.length === 0 && (
        <div className="k-tr" style={{ gridTemplateColumns: "1fr" }}>
          <span className="k-cap">No documents match. Clear the search or pick another status.</span>
        </div>
      )}
      {rows.map((row) => {
        const on = selected.has(row.slug);
        const pill = STATUS_PILL[row.status];
        const topic = topicOf(row);
        return (
          <div key={row.slug} className={`k-tr lb-row${on ? " cur" : ""}`} style={columns}>
            <button
              type="button"
              className={`lb-ck${on ? " on" : ""}`}
              onClick={() => onToggle(row.slug)}
              aria-pressed={on}
              aria-label={`Select ${row.title}`}
            >
              {on ? "✓" : ""}
            </button>
            <span>
              <span className={`k-pill c ${pill.className}`}>{pill.label}</span>
            </span>
            <Link href={`/admin/edit/${row.slug}`} className="k-pt">
              {row.title}
              <small>{rowSubtitle(row, bookTitles, now)}</small>
            </Link>
            <span className="k-tp" style={{ "--c": topic ? topicColor(topic) : "var(--dim)" } as CSSProperties}>
              {topic || "—"}
            </span>
            <span className="k-num">{relativeTime(row.updated_at, now)}</span>
            <span className="k-best">{row.status === "published" ? formatCount(row.views) : "—"}</span>
            <RowMenu
              row={row}
              onLifecycle={(next, at) => onLifecycle(row.slug, next, at ?? null)}
              onDelete={() => onDelete(row.slug)}
              onDuplicate={() => onDuplicate(row.slug)}
            />
          </div>
        );
      })}
    </div>
  );
}
