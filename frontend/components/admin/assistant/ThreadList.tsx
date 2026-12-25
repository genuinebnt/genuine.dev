"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useOptimisticAction } from "../../../hooks/useOptimisticAction";
import CloseIcon from "../../ui/CloseIcon";
import RefusedNote from "../../ui/RefusedNote";
import { Typeahead } from "../../ui/Typeahead";
import { adminList, adminListSeries } from "../../../lib/admin/client";
import { chatSubjects, filterOffers, filterWords, nothingFound, takeTyped, typedForm, typesAFilter, withFilter, withoutTyped, wordsToFind, type ChatFilter, type ChatSubject } from "../../../lib/agent/chatFilters";
import { plainLine, splitHit } from "../../../lib/agent/chatText";
import { aboutWord, afterPatch, beforePatch, groupThreads, listThreads, patchThread, stateWord, type ThreadPatch, type ThreadSummary, type ThreadView } from "../../../lib/agent/threads";
import { useAssistantThread } from "./AssistantProvider";
import { useConversationDeeds } from "./useConversationDeeds";
import { formatDay, formatTime } from "../../../lib/dates";
import { useMediaQuery } from "../../../lib/phone";
import { plural } from "../../../lib/plural";
import ErrorNote from "../../ui/ErrorNote";
import LineIcon from "../../ui/LineIcon";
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
type ThreadAction = Omit<Extract<RowAction, { run: () => void }>, "disabled"> & { tip?: string; on?: boolean };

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
  const { copy } = useConversationDeeds();
  // Over the chat the list steps aside once a conversation is chosen; beside it, it stays so the next one is a click away.
  const stepAside = () => {
    if (!beside) setHistoryOpen(false);
  };
  const openThread = (id: string, at?: string) => openThreadNow(id, at).then(stepAside);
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
  const titles = useMemo(() => known.map((value) => ({ value, group: "Chats" })), [known]);
  const [filters, setFilters] = useState<ChatFilter[]>([]);
  const [subjects, setSubjects] = useState<ChatSubject[] | null>(null);
  const offers = useMemo(() => filterOffers(query, filters, subjects ?? [], new Date()), [query, filters, subjects]);
  const words = wordsToFind(query, offers);
  const search = useMemo(() => ({ words, filters }), [words, filters]);
  const searching = words !== "" || filters.length > 0;

  // Asked for once the field is used; without them the other filters still work.
  const readSubjects = () => {
    if (subjects) return;
    setSubjects([]);
    void Promise.all([adminList(), adminListSeries()]).then(([posts, series]) => setSubjects(chatSubjects(posts, series)), () => setSubjects(null));
  };
  const type = (text: string) => {
    const typed = takeTyped(text, subjects ?? []);
    setQuery(typed.rest);
    if (typed.filters.length > 0) setFilters((chosen) => typed.filters.reduce(withFilter, chosen));
  };
  const suggested = useMemo(
    () =>
      offers.map(({ filter, group }) => {
        const { name } = filterWords(filter);
        return {
          group,
          value: typedForm(filter),
          label: name[0].toUpperCase() + name.slice(1),
          detail: typedForm(filter),
          take: () => {
            setQuery(withoutTyped);
            setFilters((chosen) => withFilter(chosen, filter));
          },
        };
      }),
    [offers],
  );
  const drop = (filter: ChatFilter) => {
    setFilters((chosen) => chosen.filter((one) => one !== filter));
    // The button that was pressed is gone. On a phone the keyboard would then cover the list.
    if (!asMenu) searchBox.current?.focus();
  };

  // Beside the chat the composer keeps the focus; over it the list is what was asked for. In a sheet the keyboard would cover the list.
  useEffect(() => {
    if (!beside && !inSheet) searchBox.current?.focus();
  }, [beside, inSheet]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        listThreads(search, view, controller.signal)
          .then((found) => {
            setRows(found);
            setFailed(false);
            if (!searching && view === "chats") setKnown(found.map((row) => row.title));
          })
          .catch(() => !controller.signal.aborted && setFailed(true));
      },
      search.words ? 200 : 0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search, searching, view, listVersion]);

  // A row that says it is at work is read again until it is not: nothing else tells this page that another conversation ended.
  const working = rows?.some((row) => row.state === "running" || row.state === "queued") ?? false;
  useEffect(() => {
    if (!working) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      // One failed look leaves the rows as they are; the next one comes soon enough.
      listThreads(search, view, controller.signal).then(setRows, () => {});
    }, RECHECK_MS);
    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, [working, search, view]);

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

  const actionsOf = (row: ThreadSummary): ThreadAction[] => {
    if (view === "deleted") return [{ label: "Restore", icon: "undo", run: () => void act(row, { deleted: false }) }];
    const pin: ThreadAction = { label: row.pinned ? "Unpin" : "Pin", icon: "pin", on: row.pinned, run: () => void act(row, { pinned: !row.pinned }) };
    const hold: ThreadAction = row.paused
      ? { label: "Resume", icon: "play", on: true, run: () => void act(row, { paused: false }) }
      : { label: "Pause", icon: "pause", tip: "Pause: what is going on holds, and nothing that waits starts", run: () => void act(row, { paused: true }) };
    return [
      ...(view === "chats" ? [pin] : []),
      ...(row.paused || row.state === "running" || row.state === "queued" ? [hold] : []),
      { label: "Rename", icon: "edit", tip: "Rename (F2)", run: () => setRenaming(row.id) },
      ...(view === "chats" && row.turns > 0 ? [{ label: "Make a copy", icon: "duplicate" as const, tip: "Make a copy: go on in it, and this one stays as it is", run: () => void copy(row.id).then(stepAside) }] : []),
      view === "archived"
        ? { label: "Restore", icon: "undo", run: () => void act(row, { archived: false }) }
        : { label: "Archive", icon: "archive", run: () => void act(row, { archived: true }) },
      { label: "Delete", icon: "bin", tip: "Delete (Del)", danger: true, run: () => void act(row, { deleted: true }) },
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
    <div ref={inSheet ? undefined : leaveMotion} className="ag-hl" role={inSheet ? undefined : beside ? "region" : "dialog"} aria-label={inSheet ? undefined : "Conversations"}>
      <div className="top">
        <Typeahead
          ref={searchBox}
          aria-label="Search conversations"
          placeholder="Search conversations"
          value={query}
          onChange={type}
          items={titles}
          offers={suggested}
          offersLead={typesAFilter(query)}
          recentScope="assistant-threads"
          listsMatches
          onFocus={readSubjects}
          onKeyDown={(event) => {
            const last = filters.at(-1);
            if (event.key === "Backspace" && query === "" && last) drop(last);
          }}
        />
        <button type="button" className="new" onClick={newChat} disabled={busy}>
          New chat
        </button>
      </div>
      {filters.length > 0 && (
        <ul className="flt" aria-label="Filters">
          {filters.map((filter) => {
            const { ask, name } = filterWords(filter);
            return (
              <li key={typedForm(filter)}>
                <small>{ask}</small>
                <span>{name}</span>
                <button type="button" aria-label={`Remove ${ask} ${name}`} onClick={() => drop(filter)}>
                  <CloseIcon size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="tabs">
        <div role="tablist">
          {VIEWS.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={view === item.id} className={view === item.id ? "on" : ""} onClick={() => setView(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="by"
          aria-haspopup="listbox"
          onClick={() => {
            searchBox.current?.focus();
            searchBox.current?.click();
          }}
        >
          Filter
        </button>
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
        {failed && <p className="none"><ErrorNote>The conversations couldn’t be loaded. Try again in a moment.</ErrorNote></p>}
        {!failed && rows === null && <Skeleton />}
        {!failed && rows !== null && groups.length === 0 && !searching && <p className="none">{NOTHING[view]}</p>}
        {!failed && rows !== null && groups.length === 0 && searching && (
          <div className="none">
            <p>{nothingFound(search)}</p>
            {filters.length > 0 && (
              <button type="button" className="k-btn" onClick={() => drop(filters[filters.length - 1])}>
                Remove “{Object.values(filterWords(filters[filters.length - 1])).join(" ")}”
              </button>
            )}
            <button
              type="button"
              className="k-btn ghost"
              onClick={() => {
                setQuery("");
                setFilters([]);
                searchBox.current?.focus();
              }}
            >
              Clear the search
            </button>
          </div>
        )}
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
              // The words around a match are shown as they stand; the start of an answer found by a filter alone reads as a line.
              const marked = row.hit !== null && words !== "";
              const preview = marked ? (row.hit ?? "") : plainLine(row.hit ?? row.preview);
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
                      <button type="button" className="open" aria-current={thread?.id === row.id || undefined} disabled={busy || view === "deleted"} onClick={() => void openThread(row.id, row.hit_run ?? undefined).catch(() => setFailed(true))} onDoubleClick={() => view === "chats" && setRenaming(row.id)}>
                        <b>
                          {running && <i className="live" aria-label="Answering now" />}
                          <span>{row.title}</span>
                        </b>
                        {preview && (
                          <span className="pv">
                            {marked
                              ? splitHit(preview, words).map((part, at) => (part.hit ? <mark key={at}>{part.text}</mark> : <Fragment key={at}>{part.text}</Fragment>))
                              : preview}
                          </span>
                        )}
                        <small>
                          {row.turns > 0 && `${plural(row.turns, "turn")} · `}
                          {when(row.updated_at, now)}
                          {about && ` · ${about}`}
                          {row.hit_wrong && " · marked wrong"}
                          {row.hit_liked && " · liked"}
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
                      <PhoneRowMenu title={row.title} actions={actionsOf(row).map(({ label, icon, danger, run }) => ({ label, icon, danger, run }))} />
                    ) : (
                      <span className="acts">
                        {actionsOf(row).map((action) => (
                          <button key={action.label} type="button" className={action.on ? "on" : action.danger ? "del" : ""} aria-label={action.label} data-tip={action.tip ?? action.label} onClick={action.run}>
                            <LineIcon name={action.icon} size={14} />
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
