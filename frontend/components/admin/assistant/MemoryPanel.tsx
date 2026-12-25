"use client";

import { areaProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addMemory,
  filterMemories,
  listMemories,
  MAX_MEMORY_CHARS,
  memoryCounts,
  patchMemory,
  recalledFor,
  type RecalledFor,
  scopeChoices,
  scopeWords,
  usage,
  type MemoryFilter,
  type MemoryItem,
  type ScopeFilter,
} from "../../../lib/agent/memory";
import { checkConflicts, downloadMemories, conflictCount, conflictSentence, forgetLabel, forgetMemories, forgetSentence, keepOneWording, memoryScopes, redundantNotes, reviewMemories, suggestionCount, seedMemories, suggestMemories, suggestSentence, UNUSED_DAYS, type Conflicts, type MemoryReview, type ScopeCount } from "../../../lib/agent/memoryCleanup";
import { adminGet } from "../../../lib/admin/client";
import { parseSlugList, RECENT_STORAGE_KEY } from "../../../lib/editor/recents";
import { Checkbox } from "../../ui/Checkbox";
import { Select } from "../../ui/Select";
import { Typeahead } from "../../ui/Typeahead";
import { HeaderPlace } from "../../header/HeaderPlace";
import OneWording from "./OneWording";
import StyleSheetPanel from "./StyleSheetPanel";
import { useChangedMark, useSiteChanges } from "../../../hooks/useSiteChanges";
import { failureWords } from "../../../lib/failureWords";
import { plural } from "../../../lib/plural";
import ErrorNote from "../../ui/ErrorNote";
import { RowsWaiting } from "@/components/ui/Skeleton";

/** The post opened last in the editor, which is what "This post" means here; none when it is gone. */
function useLastPost() {
  const [post, setPost] = useState<Parameters<typeof scopeChoices>[0]>(null);
  useEffect(() => {
    let slug: string | undefined;
    try {
      slug = parseSlugList(localStorage.getItem(RECENT_STORAGE_KEY))[0];
    } catch {
      // Storage blocked: a note can still count everywhere.
    }
    if (!slug) return;
    let gone = false;
    adminGet(slug).then((doc) => !gone && setPost(doc), () => undefined);
    return () => {
      gone = true;
    };
  }, []);
  return post;
}

/**
 * What the assistant has been asked to keep in mind (docs/AGENT-PLAN.md §5, §54): add a note by hand, edit, pin as "always",
 * trash and restore. Notes the assistant proposes arrive here only after you allowed them in the chat.
 */
export default function MemoryPanel() {
  const changed = useChangedMark();
  const [query, setQuery] = useState("");
  const [trashed, setTrashed] = useState(false);
  const [rows, setRows] = useState<MemoryItem[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [always, setAlways] = useState(false);
  const choices = scopeChoices(useLastPost());
  const [scope, setScope] = useState<MemoryItem["scope"]>("global");
  const about = choices.find((choice) => choice.scope === scope) ?? choices[0];
  /** The note just kept, until the next one or Undo. */
  const [kept, setKept] = useState<{ id: string; body: string; words: string; already: boolean } | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [known, setKnown] = useState<string[]>([]);
  const [segment, setSegment] = useState<MemoryFilter>("all");
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("any");
  const [review, setReview] = useState<MemoryReview | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const [scopes, setScopes] = useState<ScopeCount[]>([]);
  const [forgetting, setForgetting] = useState<ScopeCount | "all" | null>(null);
  const [looking, setLooking] = useState<"duplicates" | "unused" | "contradicts" | "covered" | "sheet" | null>(null);
  const [conflicts, setConflicts] = useState<Conflicts | null>(null);
  const [asking, setAsking] = useState<"check" | "suggest" | "seed" | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [why, setWhy] = useState<{ id: string; rows: RecalledFor[] | null } | null>(null);
  const toggleWhy = (id: string) => {
    if (why?.id === id) return setWhy(null);
    setWhy({ id, rows: null });
    recalledFor(id)
      .then((rows) => setWhy((now) => (now?.id === id ? { id, rows } : now)))
      .catch(() => setWhy((now) => (now?.id === id ? { id, rows: [] } : now)));
  };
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
  useSiteChanges(["memory"], () => setVersion((n) => n + 1));

  const run = useCallback(async (work: () => Promise<void>) => {
    try {
      await work();
      setFailed(null);
      setVersion((n) => n + 1);
    } catch (error) {
      setFailed(failureWords(error, "That didn’t save. Try again in a moment."));
    }
  }, []);

  const add = () => {
    const body = draft.trim();
    if (!body) return;
    void run(async () => {
      // A note about one post or series is always shown there, so the box is only for the ones that count everywhere.
      const { id, already } = await addMemory(body, always && about.scope === "global", { scope: about.scope, reference: about.reference });
      setKept({ id, body, words: about.kept, already });
      setDraft("");
      setAlways(false);
      field.current?.focus();
    });
  };
  const undoKept = ({ id, body }: { id: string; body: string }) =>
    run(async () => {
      await patchMemory(id, { trashed: true });
      setKept(null);
      setDraft((typed) => typed || body);
      field.current?.focus();
    });

  const trashAll = (notes: { id: string }[]) => run(async () => {
    for (const note of notes) await patchMemory(note.id, { trashed: true });
    setConflicts(null);
  });

  const ask = (what: "check" | "suggest" | "seed") => {
    setAsking(what);
    setSaid(null);
    void run(async () => {
      try {
        if (what === "check") {
          const answer = await checkConflicts();
          setConflicts(answer.available ? answer.found : null);
          setSaid(conflictSentence(answer));
        } else {
          setSaid(what === "seed" ? suggestSentence(await seedMemories(), "posts") : suggestSentence(await suggestMemories()));
          if (segment === "all") setSegment("proposed");
        }
      } finally {
        setAsking(null);
      }
    });
  };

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
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb">
            <Link href="/admin/assistant">Assistant</Link>
            <i>/</i>
            <span>Memory</span>
          </div>
          <h1 className="ly-h1">Memory</h1>
          <p className="ly-sub">Short notes the assistant takes into account in every conversation. It can only suggest one; nothing is kept until you allow it.</p>
        </div>
      </div>

      <StyleSheetPanel />

      <div className="add">
        <textarea {...areaProps("text")}
          ref={field}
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
          {about.scope === "global" && (
            <Checkbox checked={always} onChange={setAlways}>
              Always show it to the assistant
            </Checkbox>
          )}
          <span className="sp" />
          <span className="ag-cnt">
            {draft.length} / {MAX_MEMORY_CHARS}
          </span>
          <Select className="scope" ariaLabel="Where it counts" value={about.scope} options={choices.map(({ scope: value, label, detail }) => ({ value, label, detail }))} onChange={(value) => setScope(value as MemoryItem["scope"])} />
          <button type="button" className="k-btn xs go" disabled={!draft.trim()} onClick={add}>
            Remember
          </button>
        </div>
      </div>
      {kept && (
        <div className="kept" role="status">
          <span>{kept.already ? `Already remembered for ${kept.words}` : `Remembered for ${kept.words}`}</span>
          {!kept.already && (
            <button type="button" onClick={() => void undoKept(kept)}>
              Undo
            </button>
          )}
        </div>
      )}

      <div className="bar">
        <Typeahead listsMatches className="k-inp" aria-label="Search memories" placeholder="Search memories" value={query} onChange={setQuery} items={suggestions} recentScope="assistant-memory" />
        {total > 0 && !trashed && (
          <button type="button" className={`k-btn xs${tidyCount > 0 ? " go" : ""}`} aria-expanded={cleaning} onClick={() => setCleaning((open) => !open)}>
            {tidyCount > 0 ? `Clean up · ${plural(tidyCount, "suggestion")}` : "Clean up"}
          </button>
        )}
        {!trashed && (
          <button type="button" className="k-btn xs" disabled={asking !== null} onClick={() => ask("suggest")}>
            {asking === "suggest" ? "Reading your chats…" : "Suggest from my chats"}
          </button>
        )}
        {!trashed && (
          <button type="button" className="k-btn xs" disabled={asking !== null} onClick={() => ask("seed")}>
            {asking === "seed" ? "Reading your posts…" : "Learn from my posts"}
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
      {failed && <ErrorNote>{failed}</ErrorNote>}
      {said && <p className="ag-cnt" role="status">{said}</p>}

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
                      <p><span><b>Keep:</b> {group.keep.body}</span></p>
                      {group.redundant.map((note) => (
                        <p key={note.id}>
                          <span>{note.body}</span>
                          <button type="button" onClick={() => void trashAll([note])}>Move to trash</button>
                        </p>
                      ))}
                      <OneWording group={group} onKeep={(body) => void run(() => keepOneWording(group, body))} />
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
          <div className="ag-cl">
            <b>Check with the assistant{conflicts ? ` · ${conflictCount(conflicts)}` : ""}</b>
            <span>Asks the model whether two alike notes disagree, or a pinned note or your style sheet already says one. It compares at most 12 new pairs, quotes the words that show it and never asks twice about the same words.</span>
            <div className="a">
              <button type="button" className="k-btn xs" disabled={asking !== null} onClick={() => ask("check")}>
                {asking === "check" ? "Comparing…" : conflicts ? "Check again" : "Check now"}
              </button>
            </div>
          </div>
          {conflicts && conflicts.contradictions.length > 0 && (
            <div className="ag-cl">
              <b>Contradicts something newer · {conflicts.contradictions.length}</b>
              <span>You decide which is true.</span>
              <div className="a">
                <button type="button" className="k-btn xs" aria-pressed={looking === "contradicts"} onClick={() => setLooking(looking === "contradicts" ? null : "contradicts")}>
                  Review {conflicts.contradictions.length}
                </button>
              </div>
              {looking === "contradicts" && (
                <ul className="rv">
                  {conflicts.contradictions.map((pair) => (
                    <li key={`${pair.older.id}:${pair.newer.id}`}>
                      <p><span><b>Older:</b> {pair.older.body}<br />“{pair.older_quote}”</span></p>
                      <p><span><b>Newer:</b> {pair.newer.body}<br />“{pair.newer_quote}”</span></p>
                      <p>
                        <button type="button" onClick={() => void trashAll([pair.older])}>Keep the newer</button>
                        <button type="button" onClick={() => void trashAll([pair.newer])}>Keep the older</button>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {conflicts && conflicts.superseded.length > 0 && (
            <div className="ag-cl">
              <b>Already said by a pinned note · {conflicts.superseded.length}</b>
              <span>A note you pinned already says it, so it is shown to the assistant either way.</span>
              <div className="a">
                <button type="button" className="k-btn xs" onClick={() => void trashAll(conflicts.superseded.map((item) => item.memory))}>Remove {conflicts.superseded.length}</button>
                <button type="button" className="k-btn xs ghost" aria-pressed={looking === "covered"} onClick={() => setLooking(looking === "covered" ? null : "covered")}>Review</button>
              </div>
              {looking === "covered" && (
                <ul className="rv">
                  {conflicts.superseded.map((item) => (
                    <li key={item.memory.id}>
                      <p>
                        <span>{item.memory.body}</span>
                        <button type="button" onClick={() => void trashAll([item.memory])}>Move to trash</button>
                      </p>
                      <p><span><b>Pinned:</b> {item.by.body}</span></p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {conflicts && conflicts.in_style_sheet.length > 0 && (
            <div className="ag-cl">
              <b>Superseded by your style sheet · {conflicts.in_style_sheet.length}</b>
              <span>The style sheet already says it.</span>
              <div className="a">
                <button type="button" className="k-btn xs" onClick={() => void trashAll(conflicts.in_style_sheet.map((item) => item.memory))}>Remove {conflicts.in_style_sheet.length}</button>
                <button type="button" className="k-btn xs ghost" aria-pressed={looking === "sheet"} onClick={() => setLooking(looking === "sheet" ? null : "sheet")}>Review</button>
              </div>
              {looking === "sheet" && (
                <ul className="rv">
                  {conflicts.in_style_sheet.map((item) => (
                    <li key={item.memory.id}>
                      <p>
                        <span>{item.memory.body}</span>
                        <button type="button" onClick={() => void trashAll([item.memory])}>Move to trash</button>
                      </p>
                      <p><span><b>Style sheet:</b> “{item.quote}”</span></p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <b>Forget</b>
          <div className="ag-cl">
            <span>Choose what to clear. Each says what goes and what stays. Keep a copy first if you may want them back.</span>
            <div className="a">
              <button type="button" className="k-btn xs ghost" onClick={() => void run(() => downloadMemories("md"))}>Export Markdown</button>
              <button type="button" className="k-btn xs ghost" onClick={() => void run(() => downloadMemories("json"))}>Export JSON</button>
            </div>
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
        {rows === null && !failed && <li className="none"><RowsWaiting of="what is remembered" count={4} height={14} /></li>}
        {rows && rows.length > 0 && shown.length === 0 && <li className="none">Nothing in this view. Try All.</li>}
        {rows?.length === 0 && (
          <li className="none">{query ? `Nothing matches “${query}”.` : trashed ? "The trash is empty." : "Nothing remembered yet. Ask the assistant to remember something, or add a note above."}</li>
        )}
        {shown.map((item) => (
          <li key={item.id} {...changed(item.id)} className={item.always ? "pin" : ""}>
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
            {item.origin && <p className="why">{item.origin}</p>}
            {why?.id === item.id && (
              <ul className="why">
                {why.rows === null && <li><RowsWaiting of="where it was used" count={2} height={12} /></li>}
                {why.rows?.length === 0 && <li>No record of a question: it was recalled before records were kept, or they were cleared after 90 days.</li>}
                {why.rows?.map((row) => (
                  <li key={row.run_id}>
                    {row.question ? `“${row.question.length > 140 ? `${row.question.slice(0, 140)}…` : row.question}”` : "A conversation that was cleared"} · {new Date(row.recalled_at).toLocaleDateString()}
                  </li>
                ))}
              </ul>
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
              {item.uses > 0 && (
                <button type="button" aria-expanded={why?.id === item.id} onClick={() => toggleWhy(item.id)}>Why was this recalled?</button>
              )}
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
