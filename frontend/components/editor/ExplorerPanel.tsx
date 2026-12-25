"use client";

import Link from "next/link";
import { useMemo, useState, type DragEvent } from "react";
import type { AdminItem } from "../../lib/admin/types";
import { adminMetadata, docWiki } from "../../lib/metadata";
import { deriveTopic, topicColor } from "../../lib/topic";
import StatusLabel from "../ui/StatusLabel";
import LineIcon from "../ui/LineIcon";
import { Typeahead } from "../ui/Typeahead";
import { pathPrefix } from "../../lib/editor/address";
import { useFold } from "./Fold";
import { walkTree } from "./panelTree";
import { useRowMotion } from "./agent/useRowMotion";
import type { EditorSession } from "./useEditorSession";
import { useNowEvery } from "../../hooks/useNowEvery";
import { formatDay, formatWeekday, DAY_MS } from "../../lib/dates";
import { RowsWaiting } from "@/components/ui/Skeleton";
import LoadError from "@/components/admin/LoadError";

function since(iso: string | null, now: number): string {
  if (!iso) return "";
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours}h` : `${Math.round(hours / 24)}d`;
}

function when(iso: string | null, now: number): string {
  if (!iso) return "";
  const at = new Date(iso);
  const days = (at.getTime() - now) / DAY_MS;
  return days < 6 ? formatWeekday(at, { local: true }) : formatDay(at, { local: true });
}

/** A tree group: a header that folds its rows away, open while a filter is searching them. */
function Group({ id, label, count, searching, children }: { id: string; label: string; count: number; searching: boolean; children: React.ReactNode }) {
  const [open, toggle] = useFold(`tree-${id}`, true);
  const shown = open || searching;
  return (
    <>
      <button type="button" className="dir" aria-expanded={shown} onClick={toggle}>
        <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="m4.5 3 3 3-3 3" />
        </svg>
        {label}
        <b>{count}</b>
      </button>
      {shown && children}
    </>
  );
}

const STATUS_KIND = { draft: "draft", scheduled: "scheduled", published: "live" } as const;

/** Dragging a document onto the page drops a link to it. */
function dragLink(event: DragEvent, doc: AdminItem) {
  const href = `${pathPrefix(doc.kind)}${doc.slug}`;
  event.dataTransfer.setData("text/html", `<a href="${href}">${doc.title.replace(/[<>&"]/g, "")}</a>`);
  event.dataTransfer.setData("text/plain", href);
  event.dataTransfer.effectAllowed = "copy";
}

/**
 * Explorer: the pinned documents and the recently opened ones first (Refresh30, M307), then every document,
 * grouped the way the Library files them. Hovering a row's end pins it; dragging it onto the page links to it.
 */
export function Explorer({ session, pins, onPin, recent }: { session: EditorSession; pins: string[]; onPin: (slug: string) => void; recent: string[] }) {
  const { docs, docsRead, refreshDocs, tab, unsaved: dirty } = session;
  const tree = useRowMotion(docs);
  const [filter, setFilter] = useState("");
  const [openBooks, setOpenBooks] = useState<Set<string>>(new Set());
  const now = useNowEvery(60_000);
  const suggestions = useMemo(() => docs.map((doc) => ({ value: doc.title, detail: doc.kind, keywords: [doc.slug] })), [docs]);
  const query = filter.trim().toLowerCase();
  const shown = docs.filter((doc) => !query || doc.slug.includes(query) || doc.title.toLowerCase().includes(query));
  const posts = (status: AdminItem["status"]) => shown.filter((doc) => doc.kind === "post" && doc.status === status);
  const books = shown.filter((doc) => doc.kind === "wiki" && docWiki(adminMetadata(doc))?.parent === null);
  const pages = shown.filter((doc) => doc.kind === "page");

  const pinButton = (doc: AdminItem) => {
    const pinned = pins.includes(doc.slug);
    return (
      <button type="button" className="pin" aria-pressed={pinned} aria-label={pinned ? `Unpin ${doc.title}` : `Pin ${doc.title}`} data-tip={pinned ? "Unpin" : "Pin to the top"} onClick={() => onPin(doc.slug)}>
        {pinned ? "★" : "☆"}
      </button>
    );
  };

  const row = (doc: AdminItem, badge: string, indent = false) => {
    const current = doc.slug === tab;
    const unsaved = current && dirty;
    return (
      <div key={doc.slug} className="ed-fr" data-row={doc.slug}>
        <Link href={`/admin/edit/${encodeURIComponent(doc.slug)}`} data-tip={`${doc.title}\n/${doc.slug}`} className={`it${current ? " on" : ""}${indent ? " ind1" : ""}`} draggable onDragStart={(event) => dragLink(event, doc)}>
          <span className="dot" style={{ background: doc.kind === "post" ? topicColor(deriveTopic(doc.metadata)) : doc.kind === "wiki" ? "var(--grn)" : "var(--dim)" }} aria-hidden="true" />
          <span className="t">{doc.title || doc.slug}</span>
          {unsaved ? (
            <span className="un">Unsaved</span>
          ) : (
            <span className="b">{current ? "open" : badge}</span>
          )}
        </Link>
        {pinButton(doc)}
      </div>
    );
  };

  /** A pinned or recent document: its title over its status label and last edit; the star has a column of its own. */
  const card = (doc: AdminItem) => (
    <div key={doc.slug} className="ed-fr">
      <Link
        href={`/admin/edit/${encodeURIComponent(doc.slug)}`}
        className={`it pr${doc.slug === tab ? " on" : ""}`}
        data-tile="editor-file-card"
        data-tip={`${doc.title}\n${doc.reading_min} min read · edited ${since(doc.updated_at, now)} ago`}
        draggable
        onDragStart={(event) => dragLink(event, doc)}
      >
        <span className="t">{doc.title}</span>
        <span className="m">
          <StatusLabel kind={STATUS_KIND[doc.status]} detail={doc.status === "scheduled" ? when(doc.scheduled_at, now) : undefined} />
          <i>edited {since(doc.updated_at, now)} ago</i>
        </span>
      </Link>
      {pinButton(doc)}
    </div>
  );
  const bySlug = new Map(docs.map((doc) => [doc.slug, doc]));
  const pinned = pins.flatMap((slug) => bySlug.get(slug) ?? []);
  const recents = recent.filter((slug) => slug !== tab && !pins.includes(slug)).flatMap((slug) => bySlug.get(slug) ?? []);

  const drafts = posts("draft");
  const scheduled = posts("scheduled");
  const live = posts("published");
  return (
    <>
      <div className="ed-fx">
        <Typeahead listsMatches className="k-inp" placeholder="Filter files…" aria-label="Filter files" value={filter} onChange={setFilter} items={suggestions} recentScope="editor-files" data-page-filter="" />
        {docs.length > 0 && <span className="meta">{query ? `${shown.length} of ${docs.length}` : `${docs.length} files`}</span>}
      </div>
      <div className="tree" ref={tree} onKeyDown={walkTree}>
        {!query && (pinned.length > 0 || recents.length > 0) && (
          <div className="ed-fcards">
            {pinned.length > 0 && (
              <span className="ed-fh">
                Pinned<b>{pinned.length}</b>
              </span>
            )}
            {pinned.map(card)}
            {recents.length > 0 && (
              <span className="ed-fh">
                Recent<b>{recents.length}</b>
              </span>
            )}
            {recents.map(card)}
            <p className="ed-fhint">
              <span aria-hidden="true">⠿</span>Drag a row onto the page to link it
            </p>
          </div>
        )}
        {drafts.length > 0 && (
          <Group id="drafts" label="Posts · drafts" count={drafts.length} searching={Boolean(query)}>
            {drafts.map((doc) => row(doc, since(doc.updated_at, now)))}
          </Group>
        )}
        {scheduled.length > 0 && (
          <Group id="scheduled" label="Posts · scheduled" count={scheduled.length} searching={Boolean(query)}>
            {scheduled.map((doc) => row(doc, when(doc.scheduled_at, now)))}
          </Group>
        )}
        {live.length > 0 && (
          <Group id="live" label="Posts · live" count={live.length} searching={Boolean(query)}>
            {live.map((doc) => row(doc, since(doc.published_at, now)))}
          </Group>
        )}
        {books.length > 0 && (
          <Group id="wiki" label="Wiki · books" count={books.length} searching={Boolean(query)}>
        {books.map((book) => {
          const chapters = docs.filter((doc) => doc.kind === "wiki" && doc.slug !== book.slug && docWiki(adminMetadata(doc))?.book === book.slug);
          const open = openBooks.has(book.slug) || chapters.some((chapter) => chapter.slug === tab) || Boolean(query);
          return (
            <div key={book.slug}>
              <button
                type="button"
                className={`it${book.slug === tab ? " on" : ""}`}
                aria-expanded={open}
                onClick={() =>
                  setOpenBooks((current) => {
                    const next = new Set(current);
                    if (next.has(book.slug)) next.delete(book.slug);
                    else next.add(book.slug);
                    return next;
                  })
                }
              >
                <span className="k">
                  <LineIcon name={open ? "unfold" : "next"} size={12} />
                </span>
                <span className="t">{book.title}</span>
                <span className="b">{chapters.length}</span>
              </button>
              {open && row(book, "book", true)}
              {open && chapters.map((chapter) => row(chapter, since(chapter.updated_at, now), true))}
            </div>
          );
        })}
          </Group>
        )}
        {pages.length > 0 && (
          <Group id="pages" label="Pages" count={pages.length} searching={Boolean(query)}>
            {pages.map((doc) => row(doc, ""))}
          </Group>
        )}
        {docsRead === "waiting" && <RowsWaiting of="the files" count={8} height={16} />}
        {docsRead === "unread" && <LoadError title="The files could not be loaded" reason="The post you are writing is not affected." onRetry={() => void refreshDocs()} />}
        {docsRead === "read" && shown.length === 0 && (
          <p className="cap" style={{ padding: "8px" }}>
            {docs.length ? `Nothing matches “${filter.trim()}”.` : "Nothing written yet."}
          </p>
        )}
      </div>
    </>
  );
}

