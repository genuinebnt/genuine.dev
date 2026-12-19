"use client";

import { useCallback, useEffect, useState } from "react";
import { changesOf, listJournal, undoChange, type Change } from "../../../lib/agent/journal";

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/**
 * What a run changed in the owner's drafts, with Undo and Redo (docs/AGENT-PLAN.md §56, board section 34). The list lives in
 * the database, so it is the same after a reload. Undo is refused, with the reason, when the passage was edited since.
 */
export default function Changes({ run }: { run: string }) {
  const [changes, setChanges] = useState<Change[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ head: string; text: string } | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      setChanges(changesOf(await listJournal(run, signal)));
    } catch {
      // The list is a convenience under the answer; a failed load shows nothing rather than an error under every turn.
    }
  }, [run]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (changes.length === 0) return null;

  const press = async (change: Change) => {
    setBusy(change.head);
    setProblem(null);
    try {
      await undoChange(change.head);
    } catch (error) {
      setProblem({ head: change.head, text: error instanceof Error ? error.message : "That couldn't be undone." });
    }
    await load();
    setBusy(null);
  };

  return (
    <div className="ag-hs" role="group" aria-label="What changed">
      <div className="g">
        <span>What changed</span>
        <span className="sp" />
        <span>kept in the database</span>
      </div>
      {changes.map((change) => (
        <div key={change.head} className={`e${change.inEffect ? "" : " undone"}${problem?.head === change.head ? " cf" : ""}`}>
          <span className={`ag-sv${change.inEffect ? "" : " i"}`} />
          <span>
            <b>{change.label}</b>
            <small>
              {change.slug} · {clock(change.at)}
              {change.inEffect ? "" : " · undone"}
            </small>
            {problem?.head === change.head && <small role="alert">{problem.text}</small>}
          </span>
          {change.canUndo && (
            <button className="k-btn xs" type="button" disabled={busy !== null} onClick={() => void press(change)}>
              {change.inEffect ? "Undo" : "Redo"}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
