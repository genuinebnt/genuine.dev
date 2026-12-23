"use client";

import ItemAssist from "../assistant/ItemAssist";
import { Fragment, useState, type DragEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { placeBefore, shift, type SeriesGroup } from "../../../lib/adminSeries";
import { type LibraryRow } from "../../../lib/library";
import { usePhone } from "../../../lib/phone";
import RefusedNote from "../../ui/RefusedNote";
import StatusLabel from "../../ui/StatusLabel";
import { docStatusKind } from "../../../lib/statusLabel";
import SeriesCollectionPhone from "./SeriesCollectionPhone";
import SeriesForm from "./SeriesForm";
import SeriesTemplateForm from "./SeriesTemplateForm";
import { SERIES_STATUS } from "./seriesStatus";
import { useSeriesCollection, type SeriesCollectionProps, type SeriesModel } from "./useSeriesCollection";
import { useChangedMark } from "../../../hooks/useSiteChanges";
import { plural } from "../../../lib/plural";

/** Where a dragged post came from: a series' slug, or `null` for no series. */
type Dragging = { slug: string; from: string | null };
/**
 * The Series collection: every series with its parts in reading order, and the posts in no series. On a phone that is a
 * card per series (`SeriesCollectionPhone`); wider, the table below.
 */
export default function SeriesCollection(props: SeriesCollectionProps) {
  const model = useSeriesCollection(props);
  return usePhone() ? <SeriesCollectionPhone model={model} /> : <SeriesTable model={model} />;
}

/**
 * Drag a post onto a part to put it there (from another series or from none), onto a series' heading to add it last, or
 * onto "Not in a series" to take it out; with a part focused, Alt+↑/↓ moves it. Each move is one write that renumbers
 * every series it touches. "Edit" opens the series' own fields: name, description, status, planned parts and outcomes.
 */
function SeriesTable({ model }: { model: SeriesModel }) {
  const changed = useChangedMark();
  const [dragging, setDragging] = useState<Dragging | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const { groups, loose, visible, editing, setEditing, reorder, setParts, save, remove, created } = model;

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
          onCreated={created}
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
                  {plural(parts.length, "part")}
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
            {plural(loose.length, "post")}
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
