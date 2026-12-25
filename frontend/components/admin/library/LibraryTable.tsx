"use client";

import Link from "next/link";
import { readShareLabel } from "../../../lib/analyticsRules";
import { useAnalyticsRules } from "../../../lib/useAnalyticsRules";
import type { DocStatus } from "../../../lib/lifecycle";
import {
  formatCount,
  relativeTime,
  rowSubtitle,
  topicOf,
  type LibraryRow,
} from "../../../lib/library";
import { topicColor } from "../../../lib/topic";
import { useTopicLooks } from "../../../lib/useTopicLooks";
import TopicPill from "../../ui/TopicPill";
import FillBar from "../../ui/FillBar";
import RowMenu from "./RowMenu";
import ItemAssist from "../assistant/ItemAssist";
import StatusLabel from "../../ui/StatusLabel";
import { docStatusKind } from "../../../lib/statusLabel";
import { useChangedMark } from "../../../hooks/useSiteChanges";
import LineIcon from "../../ui/LineIcon";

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
  onToggle: (slug: string, extend: boolean) => void;
  onLifecycle: (slug: string, next: DocStatus, at?: string | null) => void;
  onDelete: (slug: string) => void;
  onDuplicate: (slug: string) => void;
}) {
  const changed = useChangedMark();
  const rules = useAnalyticsRules();
  const topicLooks = useTopicLooks();
  return (
    <div className="k-tbl lb-tbl">
      <div className="k-tr th lb-tr">
        <span />
        <span>Status</span>
        <span>Title</span>
        <span className="lb-topic">Topic</span>
        <span className="lb-upd">Updated</span>
        <span style={{ textAlign: "right" }}>Views</span>
        <span className="lb-rd">{readShareLabel(rules)}</span>
        <span />
      </div>
      {rows.length === 0 && (
        <div className="k-tr" style={{ gridTemplateColumns: "1fr" }}>
          <span className="k-cap">No documents match. Clear the search or pick another status.</span>
        </div>
      )}
      {rows.map((row) => {
        const on = selected.has(row.slug);
        const topic = topicOf(row);
        return (
          <div key={row.slug} className={`k-tr lb-tr lb-row${on ? " cur" : ""}`} {...changed(row.slug)}>
            <button
              type="button"
              className={`k-rowck${on ? " on" : ""}`}
              onClick={(event) => onToggle(row.slug, event.shiftKey)}
              aria-pressed={on}
              aria-label={`Select ${row.title}`}
            >
              {on && <LineIcon name="check" size={11} />}
            </button>
            <span>
              <StatusLabel kind={docStatusKind(row.status)} />
            </span>
            <div className="lb-tc ag-host">
              <Link href={`/admin/edit/${row.slug}`} className="k-pt">
                {row.title}
                <small>{rowSubtitle(row, bookTitles, now)}</small>
              </Link>
              <ItemAssist item={{ kind: "document", id: row.slug }} title={row.title} />
            </div>
            <span className="lb-topic">{topic ? <TopicPill label={topicLooks[topic]?.label ?? topic} color={topicColor(topic)} /> : "—"}</span>
            <span className="k-num lb-upd">{relativeTime(row.updated_at, now)}</span>
            <span className="k-best">{row.status === "published" ? formatCount(row.views) : "—"}</span>
            <span className="lb-rd rd5">
              <FillBar fraction={(row.readToEnd ?? 0) / 100} color="var(--grn)" />
              {row.readToEnd === null ? "—" : `${row.readToEnd}%`}
            </span>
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
