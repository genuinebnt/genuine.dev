"use client";

import ItemAssist from "../assistant/ItemAssist";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Fragment, useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useOptimisticAction } from "../../../hooks/useOptimisticAction";
import {
  adminCreateSeries,
  adminDeleteSeries,
  adminSetSeriesParts,
  adminUpdateSeries,
  failureReason,
  type SeriesFields,
} from "../../../lib/admin/client";
import { groupSeries, placeBefore, shift, withParts, type SeriesGroup } from "../../../lib/adminSeries";
import { type LibraryRow } from "../../../lib/library";
import RefusedNote from "../../ui/RefusedNote";
import StatusLabel from "../../ui/StatusLabel";
import { docStatusKind, type StatusKind } from "../../../lib/statusLabel";
import type { SeriesRecord } from "../../../lib/series";
import SeriesForm from "./SeriesForm";
import SeriesTemplateForm from "./SeriesTemplateForm";
import { useChangedMark } from "../../../hooks/useSiteChanges";

/** Where a dragged post came from: a series' slug, or `null` for no series. */
type Dragging = { slug: string; from: string | null };
/** The open form: an existing series by slug, or a new one. */
type Editing = { slug: string } | "new" | "template" | null;

const SERIES_STATUS: Record<SeriesRecord["status"], StatusKind> = {
  in_progress: "progress",
  complete: "complete",
};

/**
 * The Series collection: every series with its parts in reading order, and the
 * posts in no series. Drag a post onto a part to put it there (from another
 * series or from none), onto a series' heading to add it last, or onto "Not in a
 * series" to take it out; with a part focused, Alt+↑/↓ moves it. Each move is one
 * write that renumbers every series it touches. "Edit" opens the series' own
 * fields: name, description, status, planned parts and the outcome cards.
 */
export default function SeriesCollection({
  series,
  posts,
  shown,
  onError,
  onSaved,
}: {
  series: SeriesRecord[];
  /** Every post, so one in no series can be dragged in. */
  posts: LibraryRow[];
  /** Whether a series passes the search and status filter. */
  shown: (group: SeriesGroup<LibraryRow>) => boolean;
  onError: (message: string | null) => void;
  onSaved: () => void;
}) {
  const changed = useChangedMark();
  const confirm = useConfirm();
  const [dragging, setDragging] = useState<Dragging | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  // The series as shown: a move lands here at once and the refetch after the server's answer replaces it.
  const [shownSeries, setShownSeries] = useState(series);
  useEffect(() => setShownSeries(series), [series]);
  const shownNow = useRef(shownSeries);
  useEffect(() => {
    shownNow.current = shownSeries;
  });
  const beforeMove = useRef(new Map<string, SeriesRecord>());
  const reorder = useOptimisticAction<{ slug: string; order: string[] }>({
    keyOf: ({ slug }) => slug,
    apply: ({ slug, order }) => {
      const after = withParts(shownNow.current, slug, order);
      beforeMove.current = new Map(shownNow.current.filter((record, at) => record !== after[at]).map((record) => [record.slug, record]));
      setShownSeries(after);
    },
    send: ({ slug, order }) => adminSetSeriesParts(slug, order),
    rollback: () => setShownSeries((current) => current.map((record) => beforeMove.current.get(record.slug) ?? record)),
    settle: () => {
      onError(null);
      onSaved();
    },
    reasonOf: (error) => failureReason(error, "Nothing changed."),
  });
  const { groups, loose } = groupSeries(shownSeries, posts);
  const visible = groups.filter(shown);

  async function write(change: () => Promise<unknown>, failure: string) {
    try {
      await change();
      onError(null);
    } catch (e) {
      onError(failureReason(e, failure));
    }
    onSaved();
  }

  const setParts = (group: SeriesGroup<LibraryRow>, order: string[]) => reorder.run({ slug: group.series.slug, order });

  /** Drops the dragged post before `before` in `group`, or last with `null`. */
  function dropInto(group: SeriesGroup<LibraryRow>, before: string | null) {
    if (!dragging || dragging.slug === before) return;
    const order = group.parts.map((p) => p.slug);
    const next = placeBefore(order, dragging.slug, before);
    if (next.join() !== order.join()) void setParts(group, next);
  }

  function dropOut() {
    const from = groups.find((g) => g.series.slug === dragging?.from);
    if (!from || !dragging) return;
    void setParts(
      from,
      from.parts.map((p) => p.slug).filter((slug) => slug !== dragging.slug),
    );
  }

  function onPartKey(group: SeriesGroup<LibraryRow>, slug: string, e: KeyboardEvent) {
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const order = group.parts.map((p) => p.slug);
    const next = shift(order, slug, e.key === "ArrowUp" ? -1 : 1);
    if (next !== order) void setParts(group, next);
  }

  /** A drop zone's handlers; `accepts` says whether this drag may land here. */
  const zone = (id: string, accepts: boolean, drop: () => void) => ({
    onDragOver: (e: DragEvent) => {
      if (!dragging || !accepts) return;
      e.preventDefault();
      setTarget(id);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      if (accepts) drop();
      setDragging(null);
      setTarget(null);
    },
  });

  const draggable = (slug: string, from: string | null) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = "move";
      setDragging({ slug, from });
    },
    onDragEnd: () => {
      setDragging(null);
      setTarget(null);
    },
  });

  async function save(original: SeriesRecord | null, fields: SeriesFields) {
    try {
      if (original) await adminUpdateSeries(original.slug, fields);
      else await adminCreateSeries(fields);
      onError(null);
      setEditing(null);
      onSaved();
    } catch (e) {
      // The form stays open with what was typed, so nothing is lost to a refusal.
      onError(failureReason(e, "Couldn't save the series."));
    }
  }

  async function remove(record: SeriesRecord) {
    if (!(await confirm({ title: `Delete the series "${record.name}"?`, body: "Its parts stay as standalone posts.", confirmLabel: "Delete", danger: true }))) return;
    setEditing(null);
    await write(() => adminDeleteSeries(record.slug), `Couldn't delete "${record.name}".`);
  }

  return (
    <div className="k-tbl lb-tbl lb-series">
      <div className="lb-series-bar">
        <span className="k-cap">Drag a post onto a series to add it. Alt+↑/↓ moves a part.</span>
        <span className="lb-series-actions">
          <button className="k-btn xs" type="button" onClick={() => setEditing(editing === "template" ? null : "template")}>
            From template
          </button>
          <button className="k-btn xs" type="button" onClick={() => setEditing(editing === "new" ? null : "new")}>
            New series
          </button>
        </span>
      </div>
      {editing === "template" && (
        <SeriesTemplateForm
          onCreated={() => {
            setEditing(null);
            onError(null);
            onSaved();
          }}
          onCancel={() => setEditing(null)}
        />
      )}
      {editing === "new" && (
        <SeriesForm initial={null} onSave={(fields) => save(null, fields)} onCancel={() => setEditing(null)} />
      )}
      <div className="k-tr th lb-sr">
        <span>Part</span>
        <span>Status</span>
        <span>Title</span>
        <span />
      </div>
      {visible.length === 0 && (
        <div className="k-tr" style={{ gridTemplateColumns: "1fr" }}>
          <span className="k-cap">
            {groups.length === 0 ? "No series yet. Start one with New series." : "No series match. Clear the search or pick another status."}
          </span>
        </div>
      )}
      {visible.map((group) => {
        const { series: record, parts } = group;
        const open = typeof editing === "object" && editing?.slug === record.slug;
        return (
          <Fragment key={record.slug}>
            <div
              className={`k-tr grp lb-sg${target === `end:${record.slug}` ? " drop" : ""}`}
              {...changed(record.slug)}
              {...zone(`end:${record.slug}`, true, () => dropInto(group, null))}
            >
              <span className="lb-sg-name">{record.name}</span>
              <span className="lb-sg-meta">
                <StatusLabel kind={SERIES_STATUS[record.status]} />
                <span>
                  {parts.length} part{parts.length === 1 ? "" : "s"}
                  {record.planned_parts.length > 0 && ` · ${record.planned_parts.length} planned`}
                </span>
                <button
                  type="button"
                  className="lb-more"
                  aria-expanded={open}
                  onClick={() => setEditing(open ? null : { slug: record.slug })}
                >
                  {open ? "close" : "edit"}
                </button>
              </span>
            </div>
            {reorder.refusalOf(record.slug) && (
              <RefusedNote reason={reorder.refusalOf(record.slug)?.reason} onRetry={() => void reorder.retry(record.slug)} />
            )}
            <div className="lb-sga ag-host">
              <ItemAssist item={{ kind: "series", id: record.slug }} title={record.name} />
            </div>
            {open && (
              <SeriesForm
                initial={record}
                partCount={parts.length}
                onSave={(fields) => save(record, fields)}
                onCancel={() => setEditing(null)}
                onDelete={() => void remove(record)}
              />
            )}
            {parts.length === 0 && record.planned_parts.length === 0 && (
              <div className="k-tr lb-sr lb-sr-empty">
                <span />
                <span />
                <span className="k-cap">Drop a post here to make it part 1.</span>
                <span />
              </div>
            )}
            {parts.map((part, i) => (
              <div
                key={part.slug}
                {...changed(part.slug)}
                className={`k-tr lb-sr${target === part.slug ? " drop" : ""}${dragging?.slug === part.slug ? " lift" : ""}`}
                tabIndex={0}
                aria-label={`Part ${i + 1}, ${part.title}. Alt and arrow keys to move.`}
                onKeyDown={(e) => onPartKey(group, part.slug, e)}
                {...draggable(part.slug, record.slug)}
                {...zone(part.slug, true, () => dropInto(group, part.slug))}
              >
                <span className="k-num">{i + 1}</span>
                <span>
                  <StatusLabel kind={docStatusKind(part.status)} />
                </span>
                <span className="k-pt">{part.title}</span>
                <Link className="k-num" href={`/admin/edit/${part.slug}`}>
                  edit
                </Link>
              </div>
            ))}
            {record.planned_parts.map((title, i) => (
              <div key={`planned-${i}`} className="k-tr lb-sr lb-sr-planned">
                <span className="k-num">{parts.length + i + 1}</span>
                <span>
                  <StatusLabel kind="planned" />
                </span>
                <span className="k-pt">{title}</span>
                <span />
              </div>
            ))}
          </Fragment>
        );
      })}
      <div
        className={`k-tr grp lb-sg${target === "loose" ? " drop" : ""}`}
        {...zone("loose", dragging?.from != null, dropOut)}
      >
        <span className="lb-sg-name">Not in a series</span>
        <span className="lb-sg-meta">
          <span>
            {loose.length} post{loose.length === 1 ? "" : "s"}
          </span>
        </span>
      </div>
      {loose.map((post) => (
        <div
          key={post.slug}
          className={`k-tr lb-sr${dragging?.slug === post.slug ? " lift" : ""}`}
          {...draggable(post.slug, null)}
          {...zone("loose", dragging?.from != null, dropOut)}
        >
          <span className="k-num">·</span>
          <span>
            <StatusLabel kind={docStatusKind(post.status)} />
          </span>
          <span className="k-pt">{post.title}</span>
          <Link className="k-num" href={`/admin/edit/${post.slug}`}>
            edit
          </Link>
        </div>
      ))}
    </div>
  );
}
