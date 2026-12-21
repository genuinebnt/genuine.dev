"use client";

import { areaProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { addMemory, listMemories, MAX_MEMORY_CHARS, patchMemory, usage, type MemoryItem } from "../../../lib/agent/memory";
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

      <ul className="list">
        {rows === null && !failed && <li className="none">Loading…</li>}
        {rows?.length === 0 && (
          <li className="none">{query ? `Nothing matches “${query}”.` : trashed ? "The trash is empty." : "Nothing remembered yet. Ask the assistant to remember something, or add a note above."}</li>
        )}
        {rows?.map((item) => (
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
              <span>{usage(item, now)}</span>
              <span className="sp" />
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
      {trashed && rows && rows.length > 0 && <p className="ag-cnt">Trashed notes are never shown to the assistant. They are kept for 30 days; the clean-up that removes them for good is not built yet.</p>}
    </div>
  );
}
