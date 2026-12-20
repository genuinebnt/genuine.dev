"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { useEditorState } from "@tiptap/react";
import EmptyState from "../ui/EmptyState";
import { Bar } from "../ui/Skeleton";
import { diffLines } from "diff";
import { adminRevision, adminRevisions } from "../../lib/admin/client";
import type { RevisionDetail, RevisionItem } from "../../lib/admin/types";
import { hasUnsavedChanges } from "../../lib/editor/saveState";
import type { EditorSession } from "./useEditorSession";
import { jumpTo } from "./panelTree";
import { ReaderNotes } from "./ReaderNotes";
import { PINS_STORAGE_KEY, RECENT_STORAGE_KEY, togglePin, touchRecent } from "../../lib/editor/recents";
import type { Check } from "../../lib/editor/checks";
import { AiTab } from "./AiTab";
import { Explorer } from "./ExplorerPanel";
import { Find } from "./FindPanel";
import { Outline } from "./OutlinePanel";
import { useStoredList } from "./useStoredList";
import { PanelGrip } from "./PanelGrip";
import { PanelHeader } from "./PanelHeader";
import { ChecksTab } from "./RightPanel";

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

const TITLES = { files: "Explorer", outline: "Outline", find: "Find", history: "History", checks: "Checks", ai: "✦ AI" } as const;

/** The left panel: Explorer, Outline, Find or History, per the activity bar, and Checks or AI once they are moved here (M315). */
export function LeftPanel({ session, width, onResize, onResizing, history, onCompare, onCheckAction, onPublish }: { session: EditorSession; width: number; onResize: ResizeHandler; onResizing: (on: boolean) => void; history: RevisionsState; onCompare: (revision: RevisionDetail, label: string) => void; onCheckAction: (check: Check) => void; onPublish: () => void }) {
  const { layout, initial } = session;
  const [pins, setPins] = useStoredList(PINS_STORAGE_KEY);
  const [recent, setRecent] = useStoredList(RECENT_STORAGE_KEY);
  // Every document opened here goes to the top of Recent, whichever panel is showing.
  useEffect(() => {
    if (initial.slug) setRecent((current) => touchRecent(current, initial.slug));
  }, [initial.slug, setRecent]);
  return (
    <section className={`pane l${layout.leftOpen ? "" : " gone"}`} style={{ "--pw": `${width}px` } as CSSProperties} aria-hidden={!layout.leftOpen}>
      <div className="inner">
        <PanelHeader session={session} side="left">
          <span className="lab">{TITLES[layout.left]}</span>
        </PanelHeader>
        <div className="pbody">
          {layout.left === "files" && <Explorer session={session} pins={pins} onPin={(slug) => setPins((current) => togglePin(current, slug))} recent={recent} />}
          {layout.left === "outline" && <Outline session={session} />}
          {layout.left === "find" && <Find session={session} />}
          {layout.left === "history" && <History session={session} history={history} onCompare={onCompare} />}
          {layout.left === "checks" && <ChecksTab session={session} onAction={onCheckAction} />}
          {layout.left === "ai" && <AiTab session={session} onAction={onCheckAction} onPublish={onPublish} />}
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
