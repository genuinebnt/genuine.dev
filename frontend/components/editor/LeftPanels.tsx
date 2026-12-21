"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useEditorState } from "@tiptap/react";
import EmptyState from "../ui/EmptyState";
import { Bar } from "../ui/Skeleton";
import { diffLines } from "diff";
import { adminRevision, adminRevisions, nameRevision } from "../../lib/admin/client";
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
import { VersionScrubber } from "./VersionScrubber";
import { useStoredList } from "./useStoredList";
import { PanelGrip } from "./PanelGrip";
import { PanelHeader } from "./PanelHeader";
import { ChecksTab } from "./RightPanel";
import { formatDay } from "../../lib/dates";

function ago(seconds: number): string {
  const s = Math.max(0, Date.now() / 1000 - seconds);
  if (s < 60) return `${Math.round(s)} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return formatDay(seconds * 1000, { local: true });
}

/** History: the server's revisions, newest first, each comparable with now and restorable. */
function History({ session, history, onCompare }: { session: EditorSession; history: RevisionsState; onCompare: (revision: RevisionDetail, label: string) => void }) {
  const { initial, save, markdown } = session;
  const [selected, setSelected] = useState<{ id: string; detail: RevisionDetail | null; failed?: boolean } | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selected || selected.detail || selected.failed || !initial.slug) return;
    let cancelled = false;
    // Dragging the scrubber passes many versions; only the one it rests on is fetched.
    const wait = window.setTimeout(() => {
      adminRevision(initial.slug, selected.id)
        .then((detail) => !cancelled && setSelected((current) => (current?.id === detail.id ? { id: detail.id, detail } : current)))
        .catch(() => !cancelled && setSelected((current) => (current?.id === selected.id ? { id: selected.id, detail: null, failed: true } : current)));
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(wait);
    };
  }, [selected, initial.slug]);

  // A version picked far down the list shows its changes at the top, under the scrubber; bring them into view.
  const showing = selected?.detail?.id;
  useEffect(() => {
    if (showing) detailRef.current?.scrollIntoView({ block: "nearest" });
  }, [showing]);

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
  // The scrubber's stops run oldest to newest and end at Now; revisions are newest first.
  const stops = revisions.length + 1;
  const stopOf = (id: string | null) => (id === null ? revisions.length : revisions.length - 1 - revisions.findIndex((revision) => revision.id === id));
  const pick = (stop: number) => setSelected(stop >= revisions.length ? null : { id: revisions[revisions.length - 1 - stop].id, detail: null });
  const stopLabel = (stop: number) => {
    if (stop >= revisions.length) return "Now";
    const revision = revisions[revisions.length - 1 - stop];
    return `${revision.name ?? `v${number(revisions.length - 1 - stop)}`} · ${ago(revision.created_at)}`;
  };
  const wordsChange = (index: number) => {
    const older = revisions[index + 1];
    if (!older) return "";
    const delta = revisions[index].words - older.words;
    return delta === 0 ? "±0 w" : delta > 0 ? `+${delta} w` : `−${-delta} w`;
  };
  return (
    <>
      {live && <ReaderNotes slug={initial.slug} />}
      <VersionScrubber stops={stops} index={stopOf(selected?.id ?? null)} onChange={pick} label={stopLabel} />
      <div ref={detailRef}>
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
            <VersionName key={selected.id} revision={revisions.find((revision) => revision.id === selected.id)} onName={(name) => history.rename(selected.id, name)} />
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
      </div>
      <div style={{ display: "grid", gap: 2 }}>
        <button className={`ed-ver${selected === null ? " on" : ""}`} type="button" onClick={() => setSelected(null)}>
          <i />
          <b>Now</b>
          <small>{hasUnsavedChanges(save) ? "unsaved" : "saved"}</small>
        </button>
        {revisions.map((revision, index) => (
          <button
            key={revision.id}
            className={`ed-ver${revision.status === "published" ? " pub" : ""}${selected?.id === revision.id ? " on" : ""}`}
            data-tile={revision.name ? "editor-version-named" : undefined}
            data-tip={`v${number(index)} · ${revision.status} · ${ago(revision.created_at)}`}
            type="button"
            onClick={() => setSelected({ id: revision.id, detail: null })}
          >
            <i />
            {revision.name ? <b className="nm">{revision.name}</b> : <b>{revision.author === "assistant" ? `✦ Assistant · v${number(index)}` : `${revision.source === "restore" ? "↺ Restored · " : "You · "}${ago(revision.created_at).replace(" ago", "")}`}</b>}
            {revision.name ? <em className="named">named</em> : <small>{revision.author === "assistant" ? ago(revision.created_at).replace(" ago", "") : wordsChange(index)}</small>}
          </button>
        ))}

        {revisions.length === 0 && <EmptyState title="No versions yet" text="The next save makes the first." />}
      </div>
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

/** Naming the version being looked at, or clearing its name; a named version is kept (Refresh30 M308). */
function VersionName({ revision, onName }: { revision: RevisionItem | undefined; onName: (name: string | null) => Promise<void> }) {
  const [text, setText] = useState(revision?.name ?? "");
  if (!revision) return null;
  const changed = text.trim() !== (revision.name ?? "");
  const save = () => {
    if (!changed) return;
    void onName(text.trim() || null);
  };
  return (
    <div className="ed-vname" data-tile="editor-version-name">
      <input {...fieldProps("text")}
        className="k-inp"
        aria-label="Version name"
        placeholder="Name this version"
        maxLength={60}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && save()}
      />
      <button type="button" className="k-btn xs" disabled={!changed} onClick={save}>
        {text.trim() ? "Name it" : "Clear name"}
      </button>
    </div>
  );
}

/** The document's versions: the list once it arrived (null while it loads), whether the last fetch failed, and a way to ask again. */
export type RevisionsState = { revisions: RevisionItem[] | null; failed: boolean; retry: () => void; rename: (id: string, name: string | null) => Promise<void> };

/** The document's revisions, reloaded after every save. */
export function useRevisions(session: EditorSession): RevisionsState {
  const { initial, historyVersion, notify } = session;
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
  // The list shows the new name at once; if the server refuses, the old one comes back and the author is told.
  const rename = useCallback(
    async (id: string, name: string | null) => {
      if (!initial.slug) return;
      const before = revisions;
      setRevisions((list) => list?.map((revision) => (revision.id === id ? { ...revision, name } : revision)) ?? null);
      try {
        await nameRevision(initial.slug, id, name);
      } catch {
        setRevisions(before);
        notify({ icon: "!", tone: "var(--bad)", text: "The version wasn't named", detail: "the name couldn't be saved; try again" });
      }
    },
    [initial.slug, revisions, notify],
  );
  return { revisions, failed, retry, rename };
}
