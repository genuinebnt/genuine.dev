"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { useEditorState } from "@tiptap/react";
import { Typeahead } from "../ui/Typeahead";
import EmptyState from "../ui/EmptyState";
import { Bar } from "../ui/Skeleton";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { diffLines } from "diff";
import { adminRevision, adminRevisions } from "../../lib/admin/client";
import type { AdminItem, RevisionDetail, RevisionItem } from "../../lib/admin/types";
import { docWiki, adminMetadata } from "../../lib/metadata";
import { currentEntry, outlineOf } from "../../lib/editor/outline";
import { findMatches, replaceMatches, type FindOptions } from "../../lib/editor/find";
import { hasUnsavedChanges } from "../../lib/editor/saveState";
import { topicColor, deriveTopic } from "../../lib/topic";
import type { EditorSession } from "./useEditorSession";
import { ReaderNotes } from "./ReaderNotes";
import { useFold } from "./Fold";
import { PanelGrip } from "./PanelGrip";
import { PanelHeader } from "./PanelHeader";
import { useNow } from "./WorkspaceChrome";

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
  const days = (at.getTime() - now) / 86_400_000;
  return days < 6 ? at.toLocaleDateString(undefined, { weekday: "short" }) : at.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** Moves the cursor to a block (or selects it, when it can't hold a cursor) and shows it. */
export function jumpTo(session: EditorSession, pos: number) {
  const { editor } = session;
  if (!editor) return;
  const node = editor.state.doc.nodeAt(pos);
  const selection = node?.isAtom
    ? NodeSelection.create(editor.state.doc, pos)
    : TextSelection.near(editor.state.doc.resolve(Math.min(pos + 1, editor.state.doc.content.size)));
  editor.chain().focus().setMeta("addToHistory", false).command(({ tr }) => {
    tr.setSelection(selection);
    return true;
  }).scrollIntoView().run();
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

/** Up and down arrows walk a tree's rows, Home and End jump to its ends. */
function walkTree(event: React.KeyboardEvent<HTMLElement>) {
  const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
  if (!keys.includes(event.key)) return;
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>(".it")];
  const at = rows.indexOf(document.activeElement as HTMLElement);
  const next = event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 : at + (event.key === "ArrowDown" ? 1 : -1);
  const target = rows[Math.max(0, Math.min(rows.length - 1, next))];
  if (target) {
    event.preventDefault();
    target.focus();
  }
}

/** Explorer: every document, grouped the way the Library files them. */
function Explorer({ session }: { session: EditorSession }) {
  const { docs, tab, save } = session;
  const [filter, setFilter] = useState("");
  const [openBooks, setOpenBooks] = useState<Set<string>>(new Set());
  const now = useNow(60_000);
  const suggestions = useMemo(() => docs.map((doc) => ({ value: doc.title, detail: doc.kind, keywords: [doc.slug] })), [docs]);
  const query = filter.trim().toLowerCase();
  const shown = docs.filter((doc) => !query || doc.slug.includes(query) || doc.title.toLowerCase().includes(query));
  const posts = (status: AdminItem["status"]) => shown.filter((doc) => doc.kind === "post" && doc.status === status);
  const books = shown.filter((doc) => doc.kind === "wiki" && docWiki(adminMetadata(doc))?.parent === null);
  const pages = shown.filter((doc) => doc.kind === "page");
  const dirty = hasUnsavedChanges(save);

  const row = (doc: AdminItem, mark: string, badge: string, badgeColour?: string, indent = false) => {
    const current = doc.slug === tab;
    return (
      <Link key={doc.slug} href={`/admin/edit/${encodeURIComponent(doc.slug)}`} data-tip={`${doc.title}\n/${doc.slug}`} className={`it${current ? " on" : ""}${indent ? " ind1" : ""}`}>
        <span className="k" style={{ color: doc.kind === "post" ? topicColor(deriveTopic(doc.metadata)) : doc.kind === "wiki" ? "var(--grn)" : undefined }}>
          {mark}
        </span>
        <span className="t">{doc.slug}</span>
        <span className="b" style={current && dirty ? { color: "var(--warn)" } : badgeColour ? { color: badgeColour } : undefined}>
          {current && dirty ? "M" : current ? "open" : badge}
        </span>
      </Link>
    );
  };

  const drafts = posts("draft");
  const scheduled = posts("scheduled");
  const live = posts("published");
  return (
    <>
      <Typeahead className="k-inp" placeholder="Filter files…" aria-label="Filter files" style={{ height: 34, marginBottom: 8 }} value={filter} onChange={setFilter} items={suggestions} recentScope="editor-files" data-page-filter="" />
      <div className="tree" onKeyDown={walkTree}>
        {drafts.length > 0 && (
          <Group id="drafts" label="Posts · drafts" count={drafts.length} searching={Boolean(query)}>
            {drafts.map((doc) => row(doc, "●", since(doc.updated_at, now)))}
          </Group>
        )}
        {scheduled.length > 0 && (
          <Group id="scheduled" label="Posts · scheduled" count={scheduled.length} searching={Boolean(query)}>
            {scheduled.map((doc) => row(doc, "◷", when(doc.scheduled_at, now), "var(--vio)"))}
          </Group>
        )}
        {live.length > 0 && (
          <Group id="live" label="Posts · live" count={live.length} searching={Boolean(query)}>
            {live.map((doc) => row(doc, "●", since(doc.published_at, now)))}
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
                onClick={() =>
                  setOpenBooks((current) => {
                    const next = new Set(current);
                    if (next.has(book.slug)) next.delete(book.slug);
                    else next.add(book.slug);
                    return next;
                  })
                }
              >
                <span className="k">{open ? "▾" : "▸"}</span>
                <span className="t">{book.title}</span>
                <span className="b">{chapters.length}</span>
              </button>
              {open && row(book, "●", "book", undefined, true)}
              {open && chapters.map((chapter) => row(chapter, "●", since(chapter.updated_at, now), undefined, true))}
            </div>
          );
        })}
          </Group>
        )}
        {pages.length > 0 && (
          <Group id="pages" label="Pages" count={pages.length} searching={Boolean(query)}>
            {pages.map((doc) => row(doc, "●", ""))}
          </Group>
        )}
        {shown.length === 0 && (
          <p className="cap" style={{ padding: "8px" }}>
            {docs.length ? `Nothing matches “${filter.trim()}”.` : "Loading…"}
          </p>
        )}
      </div>
    </>
  );
}

/** Outline: every block, headings at the edge, the cursor's block lit. */
function Outline({ session }: { session: EditorSession }) {
  const { editor } = session;
  const outline = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return { entries: [], current: -1 };
      const entries = outlineOf(e.state.doc);
      return { entries, current: currentEntry(entries, e.state.selection.from)?.pos ?? -1 };
    },
  });
  if (!outline || outline.entries.length === 0) return <EmptyState title="No headings yet" text="Type ## to add one." />;
  return (
    <div className="tree" onKeyDown={walkTree}>
      {outline.entries.map((entry) => (
        <button key={entry.pos} type="button" className={`it${entry.heading ? "" : " ind1"}${entry.pos === outline.current ? " on" : ""}`} onClick={() => jumpTo(session, entry.pos)}>
          <span className="k">{entry.code}</span>
          <span className="t">{entry.label || "…"}</span>
          {entry.detail && (
            <span className="b" style={entry.problem ? { color: "var(--bad)" } : undefined}>
              {entry.detail}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Find and replace, over prose and over directive sources. */
function Find({ session }: { session: EditorSession }) {
  const { editor } = session;
  const [options, setOptions] = useState<FindOptions>({ query: "", caseSensitive: false, wholeWord: false, regex: false });
  const [replacement, setReplacement] = useState("");
  const [current, setCurrent] = useState(0);
  const version = useEditorState({ editor, selector: ({ editor: e }) => e?.state.doc ?? null });
  const result = useMemo(() => (version ? findMatches(version, options) : { matches: [], blocks: 0, error: null }), [version, options]);
  const toggle = (key: "caseSensitive" | "wholeWord" | "regex") => setOptions((o) => ({ ...o, [key]: !o[key] }));

  const select = (index: number) => {
    const match = result.matches[index];
    if (!match || !editor) return;
    setCurrent(index);
    if (match.source) jumpTo(session, match.from);
    else editor.chain().focus().setTextSelection({ from: match.from, to: match.to }).scrollIntoView().run();
  };
  const replace = (all: boolean) => {
    if (!editor) return;
    const targets = all ? result.matches : result.matches.slice(current, current + 1);
    if (targets.length === 0) return;
    editor.view.dispatch(replaceMatches(editor.state.tr, targets, options, replacement));
  };

  return (
    <div className="ed-find">
      <input className="k-inp" value={options.query} placeholder="Find" aria-label="Find" autoFocus onChange={(event) => setOptions({ ...options, query: event.target.value })} onKeyDown={(event) => event.key === "Enter" && select((current + 1) % Math.max(1, result.matches.length))} />
      <input className="k-inp" value={replacement} placeholder="Replace" aria-label="Replace" onChange={(event) => setReplacement(event.target.value)} />
      <div className="chips">
        <button className={`k-chip sm${options.caseSensitive ? " on" : ""}`} type="button" aria-pressed={options.caseSensitive} onClick={() => toggle("caseSensitive")}>
          Aa
        </button>
        <button className={`k-chip sm${options.wholeWord ? " on" : ""}`} type="button" aria-pressed={options.wholeWord} onClick={() => toggle("wholeWord")}>
          Whole word
        </button>
        <button className={`k-chip sm${options.regex ? " on" : ""}`} type="button" aria-pressed={options.regex} onClick={() => toggle("regex")}>
          .*
        </button>
      </div>
      <span className="cap" style={result.error ? { color: "var(--bad)" } : undefined}>
        {result.error ?? (options.query ? `${result.matches.length} match${result.matches.length === 1 ? "" : "es"} in ${result.blocks} block${result.blocks === 1 ? "" : "s"}` : "Type to search this document")}
      </span>
      {result.matches.length > 0 && (
        <div className="acts">
          <button className="k-btn xs" type="button" onClick={() => replace(false)}>
            Replace
          </button>
          <button className="k-btn xs" type="button" onClick={() => replace(true)}>
            Replace all
          </button>
        </div>
      )}
      <div className="tree">
        {result.matches.slice(0, 200).map((match, index) => (
          <button key={`${match.from}-${match.source?.start ?? 0}`} type="button" className={`it${index === current ? " on" : ""}`} onClick={() => select(index)}>
            <span className="k">{match.code}</span>
            <span className="t">
              {match.before}
              <b style={{ color: "var(--acc)" }}>{match.match}</b>
              {match.after}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ago(seconds: number): string {
  const s = Math.max(0, Date.now() / 1000 - seconds);
  if (s < 60) return `${Math.round(s)} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(seconds * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function wordDelta(before: string, after: string): string {
  const count = (text: string) => text.split(/\s+/).filter(Boolean).length;
  const delta = count(after) - count(before);
  return delta === 0 ? "±0" : delta > 0 ? `+${delta}` : `−${-delta}`;
}

/** History: the server's revisions, newest first, each comparable with now and restorable. */
function History({ session, history, onCompare }: { session: EditorSession; history: RevisionsState; onCompare: (revision: RevisionDetail, label: string) => void }) {
  const { initial, save, markdown } = session;
  const [selected, setSelected] = useState<{ id: string; detail: RevisionDetail | null; failed?: boolean } | null>(null);

  useEffect(() => {
    if (!selected || selected.detail || selected.failed || !initial.slug) return;
    let cancelled = false;
    adminRevision(initial.slug, selected.id)
      .then((detail) => !cancelled && setSelected((current) => (current?.id === detail.id ? { id: detail.id, detail } : current)))
      .catch(() => !cancelled && setSelected((current) => (current?.id === selected.id ? { id: selected.id, detail: null, failed: true } : current)));
    return () => {
      cancelled = true;
    };
  }, [selected, initial.slug]);

  const { revisions } = history;
  if (!initial.slug) return <EmptyState title="No history yet" text="Save the document once to start its history." />;
  if (history.failed)
    return (
      <EmptyState
        title="History didn't load"
        text="The versions couldn't be fetched. Your document is unaffected."
        action={
          <button type="button" className="k-btn xs" onClick={history.retry}>
            Try again
          </button>
        }
      />
    );
  if (revisions === null)
    return (
      <div className="ed-hsk" role="status" aria-label="Loading history">
        {[90, 70, 80, 60].map((width, index) => (
          <Bar key={width} width={`${width}%`} height={12} delay={index * 80} />
        ))}
      </div>
    );
  const live = session.fields.status === "published";

  const diff = selected?.detail ? diffLines(selected.detail.body_markdown, markdown()).filter((part) => part.added || part.removed) : [];
  const number = (index: number) => revisions.length - index;
  return (
    <>
      {live && <ReaderNotes slug={initial.slug} />}
      <div style={{ display: "grid", gap: 2 }}>
        <button className={`ed-ver${selected === null ? " on" : ""}`} type="button" onClick={() => setSelected(null)}>
          <i />
          <span>
            <b>Now{hasUnsavedChanges(save) ? " · unsaved" : ""}</b>
            <small>{hasUnsavedChanges(save) ? "changes since the last save" : "same as the latest version"}</small>
          </span>
          <small>—</small>
        </button>
        {revisions.map((revision, index) => (
          <button
            key={revision.id}
            className={`ed-ver${revision.status === "published" ? " pub" : ""}${selected?.id === revision.id ? " on" : ""}`}
            type="button"
            onClick={() => setSelected({ id: revision.id, detail: null })}
          >
            <i />
            <span>
              <b>
                v{number(index)} · {revision.status}
              </b>
              <small>{ago(revision.created_at)}</small>
            </span>
            <small>{selected?.id === revision.id && selected.detail ? wordDelta(selected.detail.body_markdown, markdown()) : ""}</small>
          </button>
        ))}
        {revisions.length === 0 && <EmptyState title="No versions yet" text="The next save makes the first." />}
      </div>
      {selected?.failed && (
        <EmptyState
          title="That version didn't load"
          text="Pick it again to try once more."
          action={
            <button type="button" className="k-btn xs" onClick={() => setSelected({ id: selected.id, detail: null })}>
              Try again
            </button>
          }
        />
      )}
      {selected?.detail && (
        <>
          <div className="diff" style={{ marginTop: 10 }}>
            {diff.length === 0 && <div>No differences from now.</div>}
            {diff.flatMap((part, partIndex) =>
              part.value
                .replace(/\n$/, "")
                .split("\n")
                .map((line, lineIndex) => (
                  <div key={`${partIndex}-${lineIndex}`} className={part.added ? "a" : "d"}>
                    {line || " "}
                  </div>
                )),
            )}
          </div>
          <button
            className="k-btn xs"
            type="button"
            style={{ marginTop: 10 }}
            onClick={() => selected.detail && onCompare(selected.detail, `v${number(revisions.findIndex((r) => r.id === selected.id))}`)}
          >
            Compare side by side
          </button>
        </>
      )}
    </>
  );
}

type ResizeHandler = (side: "left" | "right", width: number | null, final?: boolean) => void;

const TITLES = { files: "Explorer", outline: "Outline", find: "Find", history: "History" } as const;

/** The left panel: Explorer, Outline, Find or History, per the activity bar. */
export function LeftPanel({ session, width, onResize, onResizing, history, onCompare }: { session: EditorSession; width: number; onResize: ResizeHandler; onResizing: (on: boolean) => void; history: RevisionsState; onCompare: (revision: RevisionDetail, label: string) => void }) {
  const { layout } = session;
  return (
    <section className={`pane l${layout.leftOpen ? "" : " gone"}`} style={{ "--pw": `${width}px` } as CSSProperties} aria-hidden={!layout.leftOpen}>
      <div className="inner">
        <PanelHeader session={session} side="left">
          <span className="lab">{TITLES[layout.left]}</span>
        </PanelHeader>
        <div className="pbody">
          {layout.left === "files" && <Explorer session={session} />}
          {layout.left === "outline" && <Outline session={session} />}
          {layout.left === "find" && <Find session={session} />}
          {layout.left === "history" && <History session={session} history={history} onCompare={onCompare} />}
        </div>
      </div>
      {layout.leftOpen && <PanelGrip side="left" width={width} onResize={onResize} onResizing={onResizing} />}
    </section>
  );
}

/** The document's versions: the list once it arrived (null while it loads), whether the last fetch failed, and a way to ask again. */
export type RevisionsState = { revisions: RevisionItem[] | null; failed: boolean; retry: () => void };

/** The document's revisions, reloaded after every save. */
export function useRevisions(session: EditorSession): RevisionsState {
  const { initial, historyVersion } = session;
  const [revisions, setRevisions] = useState<RevisionItem[] | null>(initial.slug ? null : []);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!initial.slug) return;
    let cancelled = false;
    adminRevisions(initial.slug)
      .then((list) => {
        if (cancelled) return;
        setRevisions(list);
        setFailed(false);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [initial.slug, historyVersion, attempt]);
  const retry = useCallback(() => {
    setFailed(false);
    setRevisions(null);
    setAttempt((count) => count + 1);
  }, []);
  return { revisions, failed, retry };
}
