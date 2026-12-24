"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { useChangedMark } from "../../../hooks/useSiteChanges";
import { shift } from "../../../lib/adminSeries";
import { useAssistantOn } from "../../../lib/agent/available";
import { type LibraryRow } from "../../../lib/library";
import { plural } from "../../../lib/plural";
import { docStatusKind } from "../../../lib/statusLabel";
import RefusedNote from "../../ui/RefusedNote";
import StatusLabel from "../../ui/StatusLabel";
import ItemAssist, { AskAbout } from "../assistant/ItemAssist";
import PhoneRowMenu, { type RowAction } from "./PhoneRowMenu";
import LineIcon from "../../ui/LineIcon";
import SeriesForm from "./SeriesForm";
import SeriesTemplateForm from "./SeriesTemplateForm";
import { SERIES_STATUS } from "./seriesStatus";
import type { SeriesModel } from "./useSeriesCollection";

/** The Series collection on a phone: one card per series, its parts as rows, each with a "⋯" to move or remove it. */
export default function SeriesCollectionPhone({ model }: { model: SeriesModel }) {
  const changed = useChangedMark();
  const assistantOn = useAssistantOn();
  const [asking, setAsking] = useState<string | null>(null);
  const { groups, loose, visible, editing, setEditing, reorder, setParts, save, remove, created } = model;

  return (
    <div className="lb-ph lb-tbl">
      <div className="lb-ph-bar">
        <button type="button" className="k-btn lb-ph-new" aria-expanded={editing === "new"} onClick={() => setEditing(editing === "new" ? null : "new")}>
          + New series
        </button>
        <button type="button" className="k-btn" aria-expanded={editing === "template"} onClick={() => setEditing(editing === "template" ? null : "template")}>
          From template
        </button>
      </div>
      {editing === "template" && <SeriesTemplateForm onCreated={created} onCancel={() => setEditing(null)} />}
      {editing === "new" && <SeriesForm initial={null} onSave={(fields) => save(null, fields)} onCancel={() => setEditing(null)} />}
      {visible.length === 0 && (
        <p className="k-cap">{groups.length === 0 ? "No series yet. Start one with New series." : "No series match. Clear the search or pick another status."}</p>
      )}
      {visible.map((group) => {
        const { series: record, parts } = group;
        const open = typeof editing === "object" && editing?.slug === record.slug;
        const order = parts.map((p) => p.slug);
        const planned = record.planned_parts.length;
        const toggleEdit = () => setEditing(open ? null : { slug: record.slug });
        const actionsFor = (post: LibraryRow, at: number): RowAction[] => [
          { label: "Move up", icon: "up", disabled: at === 0, run: () => void setParts(group, shift(order, post.slug, -1)) },
          { label: "Move down", icon: "down", disabled: at === order.length - 1, run: () => void setParts(group, shift(order, post.slug, 1)) },
          { label: "Open in the editor", icon: "edit", href: `/admin/edit/${post.slug}` },
          { label: "Remove from the series", icon: "bin", danger: true, run: () => void setParts(group, order.filter((slug) => slug !== post.slug)) },
        ];
        return (
          <section key={record.slug} className="lb-ph-group" aria-label={record.name}>
            <header className="lb-ph-head" {...changed(record.slug)}>
              <h2>{record.name}</h2>
              <button type="button" className="lb-ph-more" aria-label={`Edit ${record.name}`} aria-expanded={open} onClick={toggleEdit}>
                <LineIcon name="edit" />
              </button>
              {assistantOn && (
                <button type="button" className="lb-ph-more" aria-label={`Ask the assistant about ${record.name}`} aria-expanded={asking === record.slug} onClick={() => setAsking(asking === record.slug ? null : record.slug)}>
                  ✦
                </button>
              )}
              <span className="m">
                <StatusLabel kind={SERIES_STATUS[record.status]} />
                {plural(parts.length, "part")}
                {planned > 0 && ` · ${planned} planned`}
              </span>
              {parts.length + planned > 0 && (
                <span className="segs" style={{ gridTemplateColumns: `repeat(${parts.length + planned}, 1fr)` }} aria-hidden="true">
                  {parts.map((part) => (
                    <i key={part.slug} className={part.status === "published" ? "y" : undefined} />
                  ))}
                  {record.planned_parts.map((title, i) => (
                    <i key={`${title}-${i}`} className="p" />
                  ))}
                </span>
              )}
            </header>
            {reorder.refusalOf(record.slug) && <RefusedNote reason={reorder.refusalOf(record.slug)?.reason} onRetry={() => void reorder.retry(record.slug)} />}
            <div className="lb-ph-ai">
              <ItemAssist item={{ kind: "series", id: record.slug }} title={record.name} ask={false} />
              {assistantOn && <AskAbout item={{ kind: "series", id: record.slug }} title={record.name} open={asking === record.slug} />}
            </div>
            {open && <SeriesForm initial={record} partCount={parts.length} onSave={(fields) => save(record, fields)} onCancel={() => setEditing(null)} onDelete={() => void remove(record)} />}
            {parts.length === 0 && planned === 0 && <p className="lb-ph-empty">No parts yet. Add a post from the list below.</p>}
            {parts.map((part, i) => (
              <div key={part.slug} className="lb-ph-row" {...changed(part.slug)}>
                <span className="n">{i + 1}</span>
                <Link href={`/admin/edit/${part.slug}`}>
                  <b>{part.title}</b>
                  <span className="m">
                    <StatusLabel kind={docStatusKind(part.status)} />
                    {part.reading_min} min
                  </span>
                </Link>
                <PhoneRowMenu title={part.title} actions={actionsFor(part, i)} />
              </div>
            ))}
            {record.planned_parts.map((title, i) => (
              <div key={`planned-${i}`} className="lb-ph-row planned">
                <span className="n">{parts.length + i + 1}</span>
                <div>
                  <b>{title}</b>
                  <span className="m">
                    <StatusLabel kind="planned" />
                  </span>
                </div>
                <PhoneRowMenu title={title} actions={[{ label: "Edit the planned parts", icon: "edit", run: () => setEditing({ slug: record.slug }) }]} />
              </div>
            ))}
          </section>
        );
      })}
      <section className="lb-ph-group" aria-label="Not in a series">
        <header className="lb-ph-head">
          <h2>Not in a series</h2>
          <span className="m">
            {plural(loose.length, "post")}
          </span>
        </header>
        {loose.map((post) => (
          <div key={post.slug} className="lb-ph-row" style={{ "--n": "var(--dim)" } as CSSProperties} {...changed(post.slug)}>
            <span className="n">·</span>
            <Link href={`/admin/edit/${post.slug}`}>
              <b>{post.title}</b>
              <span className="m">
                <StatusLabel kind={docStatusKind(post.status)} />
                {post.reading_min} min
              </span>
            </Link>
            <PhoneRowMenu
              title={post.title}
              actions={[
                ...groups.map((group): RowAction => ({ label: `Add to ${group.series.name}`, icon: "plus", run: () => void setParts(group, [...group.parts.map((p) => p.slug), post.slug]) })),
                { label: "Open in the editor", icon: "edit", href: `/admin/edit/${post.slug}` },
              ]}
            />
          </div>
        ))}
      </section>
    </div>
  );
}
