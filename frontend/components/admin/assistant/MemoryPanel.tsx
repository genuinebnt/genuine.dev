"use client";

import { areaProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  addMemory,
  filterMemories,
  listMemories,
  MAX_MEMORY_CHARS,
  memoryCounts,
  patchMemory,
  scopeWords,
  usage,
  type MemoryFilter,
  type MemoryItem,
  type ScopeFilter,
} from "../../../lib/agent/memory";
import { forgetLabel, forgetMemories, forgetSentence, memoryScopes, redundantNotes, reviewMemories, suggestionCount, UNUSED_DAYS, type MemoryReview, type ScopeCount } from "../../../lib/agent/memoryCleanup";
import { Checkbox } from "../../ui/Checkbox";
import { Typeahead } from "../../ui/Typeahead";
import { HeaderPlace } from "../../header/HeaderPlace";

/**
 * What the assistant has been asked to keep in mind (docs/AGENT-PLAN.md §5, §54): add a note by hand, edit, pin as "always",
 * trash and restore. Notes the assistant proposes arrive here only after you allowed them in the chat.
 */
export default function MemoryPanel() {
  const [query, setQuery] = useState("");
  const [trashed, setTrashed] = useState(false);
  const [rows, setRows] = useState<MemoryItem[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [always, setAlways] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [known, setKnown] = useState<string[]>([]);
  const [segment, setSegment] = useState<MemoryFilter>("all");
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("any");
  const [review, setReview] = useState<MemoryReview | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const [scopes, setScopes] = useState<ScopeCount[]>([]);
  const [forgetting, setForgetting] = useState<ScopeCount | "all" | null>(null);
  const [looking, setLooking] = useState<"duplicates" | "unused" | null>(null);
  const suggestions = useMemo(() => known.map((value) => ({ value })), [known]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        listMemories(query, trashed, controller.signal)
          .then((found) => {
            setRows(found);
            setFailed(null);
            if (!query && !trashed) setKnown(found.map((row) => row.body));
          })
          .catch(() => !controller.signal.aborted && setFailed("The memories couldn’t be loaded. Try again in a moment."));
      },
      query ? 200 : 0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, trashed, version]);

  useEffect(() => {
    const controller = new AbortController();
    reviewMemories(controller.signal)
      .then(setReview)
      .catch(() => !controller.signal.aborted && setReview(null));
    memoryScopes(controller.signal)
      .then(setScopes)
      .catch(() => !controller.signal.aborted && setScopes([]));
    return () => controller.abort();
  }, [version]);

  const run = useCallback(async (work: () => Promise<void>) => {
    try {
      await work();
      setFailed(null);
      setVersion((n) => n + 1);
    } catch (error) {
      setFailed(error instanceof Error ? error.message : "That didn’t save. Try again in a moment.");
    }
  }, []);

  const add = () => {
    const body = draft.trim();
    if (!body) return;
    void run(async () => {
      await addMemory(body, always);
      setDraft("");
      setAlways(false);
    });
  };

  const trashAll = (notes: { id: string }[]) => run(async () => {
    for (const note of notes) await patchMemory(note.id, { trashed: true });
  });

  const counts = useMemo(() => memoryCounts(rows ?? []), [rows]);
  const shown = useMemo(() => (trashed ? (rows ?? []) : filterMemories(rows ?? [], segment, scopeFilter)), [rows, trashed, segment, scopeFilter]);
  const scopesPresent = useMemo(() => [...new Set((rows ?? []).map((row) => row.scope))], [rows]);
  const tidyCount = review ? suggestionCount(review) : 0;
  const total = scopes.reduce((sum, item) => sum + item.count, 0);
  const forget = () => {
    const target = forgetting;
    if (!target) return;
    setForgetting(null);
    void run(async () => {
      if (target === "all") await forgetMemories("all", null);
      else await forgetMemories(target.scope, target.reference);
    });
  };
  const now = new Date();
  return (
    <div className="ag-page ag-mem">
      <HeaderPlace here="Assistant" />
      <div className="mh">
        <div>
          <h2>Memory</h2>
          <p>Short notes the assistant takes into account in every conversation. It can only suggest one; nothing is kept until you allow it.</p>
        </div>
        <Link className="k-btn xs" href="/admin/assistant">
          ← Assistant
        </Link>
      </div>

      <div className="add">
        <textarea {...areaProps("text")}
          aria-label="New memory"
          placeholder="Add a note, for example: I prefer short posts with one diagram"
          maxLength={MAX_MEMORY_CHARS}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              add();
            }
          }}
        />
        <div className="tb">
          <Checkbox checked={always} onChange={setAlways}>
            Always show it to the assistant
          </Checkbox>
          <span className="sp" />
          <span className="ag-cnt">
            {draft.length} / {MAX_MEMORY_CHARS}
          </span>
          <button type="button" className="k-btn xs go" disabled={!draft.trim()} onClick={add}>
            Remember
          </button>
        </div>
      </div>

      <div className="bar">
        <Typeahead className="k-inp" aria-label="Search memories" placeholder="Search memories" value={query} onChange={setQuery} items={suggestions} recentScope="assistant-memory" />
        {total > 0 && !trashed && (
          <button type="button" className={`k-btn xs${tidyCount > 0 ? " go" : ""}`} aria-expanded={cleaning} onClick={() => setCleaning((open) => !open)}>
            {tidyCount > 0 ? `Clean up · ${tidyCount} ${tidyCount === 1 ? "suggestion" : "suggestions"}` : "Clean up"}
          </button>
        )}
        {!trashed && rows && rows.length > 0 && (
          <div className="tabs" role="tablist" aria-label="Show">
            {(["all", "proposed", "always"] as const).map((id) => (
              <button key={id} type="button" role="tab" aria-selected={segment === id} className={segment === id ? "on" : ""} onClick={() => setSegment(id)}>
                {id === "all" ? "All" : id === "proposed" ? "Proposed" : "Always"} {counts[id]}
              </button>
            ))}
          </div>
        )}
        {!trashed && scopesPresent.length > 1 && (
          <div className="tabs" role="tablist" aria-label="Scope">
            {(["any", ...scopesPresent] as ScopeFilter[]).map((id) => (
              <button key={id} type="button" role="tab" aria-selected={scopeFilter === id} className={scopeFilter === id ? "on" : ""} onClick={() => setScopeFilter(id)}>
                {id === "any" ? "Any scope" : id === "global" ? "Everywhere" : id === "series" ? "Series" : "Posts"}
              </button>
            ))}
          </div>
        )}
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!trashed} className={trashed ? "" : "on"} onClick={() => setTrashed(false)}>
            Remembered
          </button>
          <button type="button" role="tab" aria-selected={trashed} className={trashed ? "on" : ""} onClick={() => setTrashed(true)}>
            Trash
          </button>
        </div>
      </div>
      {failed && <p className="err" role="alert">{failed}</p>}

      {cleaning && total > 0 && !trashed && (
        <section className="clean" aria-label="Clean up memory">
          <b>Clean up memory</b>
          <span className="ag-cnt">Nothing is removed until you accept. Removed items wait in Trash for 30 days.</span>
          {review && review.duplicates.length > 0 && (
            <div className="ag-cl">
              <b>Duplicates · {redundantNotes(review).length}</b>
              <span>Merge into one, keeping the newest wording (a pinned note is kept first).</span>
              <div className="a">
                <button type="button" className="k-btn xs go" onClick={() => void trashAll(redundantNotes(review))}>Merge all {redundantNotes(review).length}</button>
                <button type="button" className="k-btn xs ghost" aria-pressed={looking === "duplicates"} onClick={() => setLooking(looking === "duplicates" ? null : "duplicates")}>Review</button>
              </div>
              {looking === "duplicates" && (
                <ul className="rv">
                  {review.duplicates.map((group) => (
                    <li key={group.keep.id}>
                      <p><b>Keep:</b> {group.keep.body}</p>
                      {group.redundant.map((note) => (
                        <p key={note.id}>
                          <span>{note.body}</span>
                          <button type="button" onClick={() => void trashAll([note])}>Move to trash</button>
                        </p>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {review && review.unused.length > 0 && (
            <div className="ag-cl">
              <b>Not used in {UNUSED_DAYS} days · {review.unused.length}</b>
              <span>Probably stale. They are not recalled while in Trash.</span>
              <div className="a">
                <button type="button" className="k-btn xs" onClick={() => void trashAll(review.unused)}>Move to Trash</button>
                <button type="button" className="k-btn xs ghost" aria-pressed={looking === "unused"} onClick={() => setLooking(looking === "unused" ? null : "unused")}>Review</button>
              </div>
              {looking === "unused" && (
                <ul className="rv">
                  {review.unused.map((note) => (
                    <li key={note.id}>
                      <p>
                        <span>{note.body}</span>
                        <button type="button" onClick={() => void trashAll([note])}>Move to trash</button>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <b>Forget</b>
          <div className="ag-cl">
            <span>Choose what to clear. Each says what goes and what stays.</span>
            <div className="a">
              {scopes.map((item) => (
                <button key={`${item.scope}:${item.reference ?? ""}`} type="button" className="k-btn xs" onClick={() => setForgetting(item)}>
                  {forgetLabel(item)}
                </button>
              ))}
              <button type="button" className="k-btn xs" onClick={() => setForgetting("all")}>
                Everything · {total}
              </button>
            </div>
            {forgetting && (
              <div className="ask" role="alertdialog" aria-label="Forget notes">
                <span>
                  {forgetSentence(
                    forgetting === "all" ? total : forgetting.count,
                    total,
                    forgetting === "all" ? "everything" : forgetLabel(forgetting).replace(/ · \d+$/, "").toLowerCase(),
                  )}
                </span>
                <div className="a">
                  <button type="button" className="k-btn xs go" onClick={forget}>Forget</button>
                  <button type="button" className="k-btn xs ghost" onClick={() => setForgetting(null)}>Keep them</button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      <ul className="list">
        {rows === null && !failed && <li className="none">Loading…</li>}
        {rows && rows.length > 0 && shown.length === 0 && <li className="none">Nothing in this view. Try All.</li>}
        {rows?.length === 0 && (
          <li className="none">{query ? `Nothing matches “${query}”.` : trashed ? "The trash is empty." : "Nothing remembered yet. Ask the assistant to remember something, or add a note above."}</li>
        )}
        {shown.map((item) => (
          <li key={item.id} className={item.always ? "pin" : ""}>
            {editing === item.id ? (
              <textarea {...areaProps("text")}
                className="edit"
                aria-label="Edit memory"
                defaultValue={item.body}
                maxLength={MAX_MEMORY_CHARS}
                autoFocus
                onBlur={() => setEditing(null)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setEditing(null);
                  if (event.key === "Enter" && !event.shiftKey && event.currentTarget.value.trim()) {
                    event.preventDefault();
                    const body = event.currentTarget.value.trim();
                    setEditing(null);
                    if (body !== item.body) void run(() => patchMemory(item.id, { body }));
                  }
                }}
              />
            ) : (
              <p>{item.body}</p>
            )}
            <div className="meta">
              {item.always && <span className="tp" style={{ ["--c" as string]: "var(--vio)" }}>always</span>}
              {!trashed && (
                <span className="tp" style={{ ["--c" as string]: item.state === "proposed" ? "var(--warn)" : "var(--grn)" }}>
                  {item.state}
                </span>
              )}
              <span>{scopeWords(item)}</span>
              <span>{usage(item, now)}</span>
              <span className="sp" />
              {!trashed && item.state === "proposed" && (
                <>
                  <button type="button" className="go" onClick={() => void run(() => patchMemory(item.id, { decision: "approved" }))}>Approve</button>
                  <button type="button" onClick={() => void run(() => patchMemory(item.id, { decision: "rejected" }))}>Reject</button>
                </>
              )}
              {!trashed && (
                <>
                  <button type="button" onClick={() => setEditing(item.id)}>Edit</button>
                  <button type="button" aria-pressed={item.always} onClick={() => void run(() => patchMemory(item.id, { always: !item.always }))}>
                    {item.always ? "Unpin" : "Pin as always"}
                  </button>
                </>
              )}
              <button type="button" onClick={() => void run(() => patchMemory(item.id, { trashed: !trashed }))}>
                {trashed ? "Restore" : "Move to trash"}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {trashed && rows && rows.length > 0 && <p className="ag-cnt">Trashed notes are never shown to the assistant. They are kept for 30 days and then deleted for good.</p>}
    </div>
  );
}
