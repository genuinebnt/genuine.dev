"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useOptimisticAction } from "../../../hooks/useOptimisticAction";
import RefusedNote from "../../ui/RefusedNote";
import { Typeahead } from "../../ui/Typeahead";
import { afterPatch, beforePatch, groupThreads, listThreads, patchThread, type ThreadPatch, type ThreadSummary } from "../../../lib/agent/threads";
import { useAssistantThread } from "./AssistantProvider";
import { formatDay, formatTime } from "../../../lib/dates";

function when(iso: string, now: Date): string {
  const at = new Date(iso);
  const sameDay = at.toDateString() === now.toDateString();
  return sameDay ? formatTime(at, { local: true }) : formatDay(at, { local: true });
}

/**
 * The conversations, searchable, with pin, rename and archive (docs/AGENT-PLAN.md §41 "History"). Archiving can be undone for
 * a few seconds and later from the Archived tab; nothing here deletes a conversation.
 */
export default function ThreadList({ beside = false }: { beside?: boolean }) {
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
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [rows, setRows] = useState<ThreadSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [undo, setUndo] = useState<ThreadSummary | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);
  const searchBox = useRef<HTMLInputElement>(null);
  // Titles seen when nothing was typed: what the search suggests.
  const [known, setKnown] = useState<string[]>([]);
  const titles = useMemo(() => known.map((value) => ({ value })), [known]);

  // Beside the chat the composer keeps the focus; over it the list is what was asked for.
  useEffect(() => {
    if (!beside) searchBox.current?.focus();
  }, [beside]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        listThreads(query, archived, controller.signal)
          .then((found) => {
            setRows(found);
            setFailed(false);
            if (!query && !archived) setKnown(found.map((row) => row.title));
          })
          .catch(() => !controller.signal.aborted && setFailed(true));
      },
      query ? 200 : 0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, archived, listVersion]);

  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  // Pin, rename and archive answer at once; a refusal puts the thread back and the row says so (M358).
  const change = useOptimisticAction<{ row: ThreadSummary; patch: ThreadPatch; index: number }>({
    keyOf: ({ row }) => row.id,
    apply: ({ row, patch }) => setRows((current) => current && afterPatch(current, row.id, patch)),
    send: ({ row, patch }) => patchThread(row.id, patch),
    rollback: ({ row, index }) => setRows((current) => current && beforePatch(current, row, index)),
    settle: (_, { row, patch }) => {
      changed(row.id, patch.title, patch.archived === true);
      if (patch.archived === true) {
        setUndo(row);
        window.clearTimeout(undoTimer.current);
        undoTimer.current = window.setTimeout(() => setUndo(null), 8000);
      }
    },
  });
  const act = (row: ThreadSummary, patch: ThreadPatch) => change.run({ row, patch, index: rows?.findIndex((candidate) => candidate.id === row.id) ?? 0 });

  const now = new Date();
  const groups = rows ? (archived ? [{ label: "Archived", threads: rows }].filter((g) => g.threads.length) : groupThreads(rows, now)) : [];

  return (
    <div className="ag-hl" role="dialog" aria-label="Conversations">
      <div className="top">
        <Typeahead ref={searchBox} aria-label="Search conversations" placeholder="Search conversations" value={query} onChange={setQuery} items={titles} recentScope="assistant-threads" />
        <button type="button" className="new" onClick={newChat} disabled={busy}>
          New chat
        </button>
      </div>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={!archived} className={archived ? "" : "on"} onClick={() => setArchived(false)}>
          Chats
        </button>
        <button type="button" role="tab" aria-selected={archived} className={archived ? "on" : ""} onClick={() => setArchived(true)}>
          Archived
        </button>
      </div>
      {undo && (
        <div className="undo" role="status">
          <span>Archived “{undo.title}”</span>
          <button
            type="button"
            onClick={() => {
              window.clearTimeout(undoTimer.current);
              setUndo(null);
              void act(undo, { archived: false }).then((kept) => !kept && setUndo(undo));
            }}
          >
            Undo
          </button>
        </div>
      )}
      <div className="rows">
        {failed && <p className="none">The conversations couldn’t be loaded. Try again in a moment.</p>}
        {!failed && rows === null && <p className="none">Loading…</p>}
        {!failed && rows !== null && groups.length === 0 && (
          <p className="none">{query ? `Nothing matches “${query}”.` : archived ? "Nothing archived." : "No conversations yet. Ask something and it will be kept here."}</p>
        )}
        {groups.map((group) => (
          <section key={group.label} aria-label={group.label}>
            <h5>{group.label}</h5>
            {group.threads.map((row) => (
              <Fragment key={row.id}>
                <div className={`row${thread?.id === row.id ? " cur" : ""}`}>
                  {renaming === row.id ? (
                    <input {...fieldProps("text")}
                      className="ren"
                      aria-label="Conversation name"
                      defaultValue={row.title}
                      autoFocus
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
                    <button type="button" className="open" disabled={busy} onClick={() => void openThread(row.id).catch(() => setFailed(true))}>
                      <b>{row.title}</b>
                      <small>
                        {row.turns} {row.turns === 1 ? "turn" : "turns"} · {when(row.updated_at, now)}
                      </small>
                    </button>
                  )}
                  <span className="acts">
                    {!archived && (
                      <button type="button" className={row.pinned ? "on" : ""} aria-pressed={row.pinned} aria-label={row.pinned ? "Unpin" : "Pin"} data-tip={row.pinned ? "Unpin" : "Pin"} onClick={() => void act(row, { pinned: !row.pinned })}>
                        ●
                      </button>
                    )}
                    <button type="button" aria-label="Rename" data-tip="Rename" onClick={() => setRenaming(row.id)}>
                      ✎
                    </button>
                    <button type="button" aria-label={archived ? "Restore" : "Archive"} data-tip={archived ? "Restore" : "Archive"} onClick={() => void act(row, { archived: !archived })}>
                      {archived ? "↺" : "▭"}
                    </button>
                  </span>
                </div>
              {change.refusalOf(row.id) && <RefusedNote onRetry={() => void change.retry(row.id)} />}
              </Fragment>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
