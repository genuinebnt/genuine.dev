"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useOptimisticAction } from "../../../hooks/useOptimisticAction";
import RefusedNote from "../../ui/RefusedNote";
import { Typeahead } from "../../ui/Typeahead";
import { plainLine, splitHit } from "../../../lib/agent/chatText";
import { aboutWord, afterPatch, beforePatch, copyThread, groupThreads, listThreads, patchThread, stateWord, type ThreadPatch, type ThreadSummary, type ThreadView } from "../../../lib/agent/threads";
import { useAssistantThread } from "./AssistantProvider";
import { formatDay, formatTime } from "../../../lib/dates";
import { failureWords } from "../../../lib/failureWords";
import { showToast } from "../../../lib/toast";
import { useMediaQuery } from "../../../lib/phone";
import { plural } from "../../../lib/plural";
import PhoneRowMenu, { type RowAction } from "../library/PhoneRowMenu";

function when(iso: string, now: Date): string {
  const at = new Date(iso);
  const sameDay = at.toDateString() === now.toDateString();
  return sameDay ? formatTime(at, { local: true }) : formatDay(at, { local: true });
}

const VIEWS: { id: ThreadView; label: string }[] = [
  { id: "chats", label: "Chats" },
  { id: "archived", label: "Archived" },
  { id: "deleted", label: "Deleted" },
];
const NOTHING: Record<ThreadView, string> = {
  chats: "No conversations yet. Ask something and it will be kept here.",
  archived: "Nothing archived.",
  deleted: "Nothing deleted. A deleted conversation stays here for 30 days, then goes for good.",
};

/** What a conversation can be told to do: a mark in the strip a mouse uncovers, or a named row in a finger's menu. */
type ThreadAction = Omit<Extract<RowAction, { run: () => void }>, "disabled"> & { glyph: string; tip?: string; on?: boolean };

/** How long Undo stays on screen after an archive or a delete. */
const UNDO_MS = 8000;
/** How often the list is read again while a conversation in it is at work. */
const RECHECK_MS = 5000;

/**
 * The conversations (docs/AGENT-PLAN.md §41 "History"): searched in titles, questions and answers with the matching words shown,
 * grouped by day with the pinned ones on top, each with the start of its last answer. Pin, rename, archive and delete answer at
 * once; archive and delete offer Undo, and a deleted conversation waits 30 days in the Deleted tab before it is removed.
 * The arrow keys move between rows, Delete deletes the focused one and F2 renames it.
 */
export default function ThreadList({ beside = false, inSheet = false }: { beside?: boolean; inSheet?: boolean }) {
  const { thread, openThread: openThreadNow, newChat: newChatNow, changed, listVersion, busy, setHistoryOpen } = useAssistantThread();
  // Over the chat the list steps aside once a conversation is chosen; beside it, it stays so the next one is a click away.
  const stepAside = () => {
    if (!beside) setHistoryOpen(false);
  };
  const openThread = (id: string) => openThreadNow(id).then(stepAside);
  const newChat = () => {
    newChatNow();
    stepAside();
  };
  // Without a mouse nothing uncovers the strip of marks, and shown all the time it would lie over the titles.
  const noHover = useMediaQuery("(hover: none)");
  const asMenu = inSheet || noHover;
  const [query, setQuery] = useState("");
  const [view, setView] = useState<ThreadView>("chats");
  const [rows, setRows] = useState<ThreadSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ row: ThreadSummary; verb: "Archived" | "Deleted" } | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const undoTimer = useRef<number | undefined>(undefined);
  const searchBox = useRef<HTMLInputElement>(null);
  // Titles seen when nothing was typed: what the search suggests.
  const [known, setKnown] = useState<string[]>([]);
  const titles = useMemo(() => known.map((value) => ({ value })), [known]);

  // Beside the chat the composer keeps the focus; over it the list is what was asked for. In a sheet the keyboard would cover the list.
  useEffect(() => {
    if (!beside && !inSheet) searchBox.current?.focus();
  }, [beside, inSheet]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        listThreads(query, view, controller.signal)
          .then((found) => {
            setRows(found);
            setFailed(false);
            if (!query && view === "chats") setKnown(found.map((row) => row.title));
          })
          .catch(() => !controller.signal.aborted && setFailed(true));
      },
      query ? 200 : 0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, view, listVersion]);

  // A row that says it is at work is read again until it is not: nothing else tells this page that another conversation ended.
  const working = rows?.some((row) => row.state === "running" || row.state === "queued") ?? false;
  useEffect(() => {
    if (!working) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      // One failed look leaves the rows as they are; the next one comes soon enough.
      listThreads(query, view, controller.signal).then(setRows, () => {});
    }, RECHECK_MS);
    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, [working, query, view]);

  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  // Pin, rename, archive and delete answer at once; a refusal puts the thread back and the row says so (M358).
  const change = useOptimisticAction<{ row: ThreadSummary; patch: ThreadPatch; index: number }>({
    keyOf: ({ row }) => row.id,
    apply: ({ row, patch }) => setRows((current) => current && afterPatch(current, row.id, patch)),
    send: ({ row, patch }) => patchThread(row.id, patch),
    rollback: ({ row, index }) => setRows((current) => current && beforePatch(current, row, index)),
    settle: (_, { row, patch }) => {
      changed(row.id, patch.title, patch.archived === true || patch.deleted === true);
      const verb = patch.archived === true ? "Archived" : patch.deleted === true ? "Deleted" : null;
      if (verb) {
        setUndo({ row, verb });
        window.clearTimeout(undoTimer.current);
        undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
      }
    },
  });
  const act = (row: ThreadSummary, patch: ThreadPatch) => change.run({ row, patch, index: rows?.findIndex((candidate) => candidate.id === row.id) ?? 0 });

  /** Goes on in a copy; beside an answer still being written the copy waits in the list. */
  const copy = (row: ThreadSummary) =>
    copyThread(row.id).then(
      (id) => {
        changed(row.id);
        if (!busy) void openThread(id).catch(() => setFailed(true));
      },
      (error: unknown) => showToast({ tone: "error", text: failureWords(error, "The conversation could not be copied. Try again in a moment.") }),
    );

  const actionsOf = (row: ThreadSummary): ThreadAction[] => {
    if (view === "deleted") return [{ label: "Restore", glyph: "↺", run: () => void act(row, { deleted: false }) }];
    const pin: ThreadAction = { label: row.pinned ? "Unpin" : "Pin", glyph: "●", on: row.pinned, run: () => void act(row, { pinned: !row.pinned }) };
    const hold: ThreadAction = row.paused
      ? { label: "Resume", glyph: "▸", on: true, run: () => void act(row, { paused: false }) }
      : { label: "Pause", glyph: "‖", tip: "Pause: what is going on holds, and nothing that waits starts", run: () => void act(row, { paused: true }) };
    return [
      ...(view === "chats" ? [pin] : []),
      ...(row.paused || row.state === "running" || row.state === "queued" ? [hold] : []),
      { label: "Rename", glyph: "✎", tip: "Rename (F2)", run: () => setRenaming(row.id) },
      ...(view === "chats" && row.turns > 0 ? [{ label: "Make a copy", glyph: "⧉", tip: "Make a copy: go on in it, and this one stays as it is", run: () => void copy(row) }] : []),
      view === "archived"
        ? { label: "Restore", glyph: "↺", run: () => void act(row, { archived: false }) }
        : { label: "Archive", glyph: "▭", run: () => void act(row, { archived: true }) },
      { label: "Delete", glyph: "✕", tip: "Delete (Del)", danger: true, run: () => void act(row, { deleted: true }) },
    ];
  };

  const now = new Date();
  const groups = rows ? (view === "chats" ? groupThreads(rows, now) : [{ label: view === "archived" ? "Archived" : "Deleted", threads: rows }].filter((g) => g.threads.length)) : [];

  // The arrow keys walk the rows (and the search box above them), the way a list in a native app does.
  const walk = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const row = target.closest<HTMLElement>(".row");
    if (!row || target instanceof HTMLInputElement) return;
    const opens = Array.from(list.current?.querySelectorAll<HTMLElement>(".row .open") ?? []);
    const at = opens.indexOf(row.querySelector<HTMLElement>(".open") as HTMLElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = opens[at + (event.key === "ArrowDown" ? 1 : -1)];
      if (next) next.focus();
      else if (event.key === "ArrowUp") searchBox.current?.focus();
    }
    const id = row.dataset.id;
    const found = rows?.find((candidate) => candidate.id === id);
    if (!found) return;
    if (event.key === "Delete" && view !== "deleted") {
      event.preventDefault();
      opens[at + 1]?.focus();
      void act(found, { deleted: true });
    }
    if (event.key === "F2" && view === "chats") {
      event.preventDefault();
      setRenaming(found.id);
    }
  };

  return (
    <div ref={inSheet ? undefined : leaveMotion} className="ag-hl" role={inSheet ? undefined : "dialog"} aria-label={inSheet ? undefined : "Conversations"}>
      <div className="top">
        <Typeahead ref={searchBox} aria-label="Search conversations" placeholder="Search conversations" value={query} onChange={setQuery} items={titles} recentScope="assistant-threads" listsMatches />
        <button type="button" className="new" onClick={newChat} disabled={busy}>
          New chat
        </button>
      </div>
      <div className="tabs" role="tablist">
        {VIEWS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={view === item.id} className={view === item.id ? "on" : ""} onClick={() => setView(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      {undo && (
        <div className="undo" role="status" key={undo.row.id}>
          <span>
            {undo.verb} “{undo.row.title}”
          </span>
          <button
            type="button"
            onClick={() => {
              const { row, verb } = undo;
              window.clearTimeout(undoTimer.current);
              setUndo(null);
              void act(row, verb === "Archived" ? { archived: false } : { deleted: false }).then((kept) => !kept && setUndo({ row, verb }));
            }}
          >
            Undo
          </button>
          <i style={{ animationDuration: `${UNDO_MS}ms` }} />
        </div>
      )}
      <div className="rows" ref={list} onKeyDown={walk}>
        {failed && <p className="none">The conversations couldn’t be loaded. Try again in a moment.</p>}
        {!failed && rows === null && <Skeleton />}
        {!failed && rows !== null && groups.length === 0 && <p className="none">{query ? `Nothing matches “${query}”.` : NOTHING[view]}</p>}
        {view === "deleted" && rows !== null && rows.length > 0 && <p className="none keep">Removed for good 30 days after they were deleted.</p>}
        {groups.map((group) => (
          <section key={group.label} aria-label={group.label}>
            <h5>
              {group.label}
              <span>{group.threads.length}</span>
            </h5>
            {group.threads.map((row, index) => {
              const running = busy && thread?.id === row.id;
              const standing = stateWord(row.state);
              const about = aboutWord(row.about_scope);
              const preview = row.hit ?? plainLine(row.preview);
              return (
                <Fragment key={row.id}>
                  <div className={`row${thread?.id === row.id ? " cur" : ""}`} data-id={row.id} style={{ ["--i" as string]: Math.min(index, 9), ["--marks" as string]: actionsOf(row).length }}>
                    {renaming === row.id ? (
                      <input {...fieldProps("text")}
                        className="ren"
                        aria-label="Conversation name"
                        defaultValue={row.title}
                        autoFocus
                        onFocus={(event) => event.currentTarget.select()}
                        onBlur={() => setRenaming(null)}
                        onKeyDown={(event) => {
                          if (event.key === "Escape") setRenaming(null);
                          if (event.key === "Enter" && event.currentTarget.value.trim()) {
                            void act(row, { title: event.currentTarget.value.trim() });
                            setRenaming(null);
                          }
                        }}
                      />
                    ) : (
                      <button type="button" className="open" disabled={busy || view === "deleted"} onClick={() => void openThread(row.id).catch(() => setFailed(true))} onDoubleClick={() => view === "chats" && setRenaming(row.id)}>
                        <b>
                          {running && <i className="live" aria-label="Answering now" />}
                          <span>{row.title}</span>
                        </b>
                        {preview && (
                          <span className="pv">
                            {row.hit
                              ? splitHit(preview, query).map((part, at) => (part.hit ? <mark key={at}>{part.text}</mark> : <Fragment key={at}>{part.text}</Fragment>))
                              : preview}
                          </span>
                        )}
                        <small>
                          {row.turns > 0 && `${plural(row.turns, "turn")} · `}
                          {when(row.updated_at, now)}
                          {about && ` · ${about}`}
                          {standing && (
                            <>
                              {" · "}
                              <span style={{ color: standing.color }}>{standing.text}</span>
                            </>
                          )}
                        </small>
                      </button>
                    )}
                    {asMenu ? (
                      <PhoneRowMenu title={row.title} actions={actionsOf(row).map(({ label, danger, run }) => ({ label, danger, run }))} />
                    ) : (
                      <span className="acts">
                        {actionsOf(row).map((action) => (
                          <button key={action.label} type="button" className={action.on ? "on" : action.danger ? "del" : ""} aria-label={action.label} data-tip={action.tip ?? action.label} onClick={action.run}>
                            {action.glyph}
                          </button>
                        ))}
                      </span>
                    )}
                  </div>
                  {change.refusalOf(row.id) && <RefusedNote onRetry={() => void change.retry(row.id)} />}
                </Fragment>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}

/** Rows' shapes while the first list loads, so the pane does not jump when they arrive. */
function Skeleton() {
  return (
    <div className="sk" aria-hidden>
      {[0, 1, 2, 3].map((n) => (
        <div key={n} style={{ ["--i" as string]: n }}>
          <b />
          <span />
        </div>
      ))}
    </div>
  );
}
