"use client";

import { useCallback, useEffect, useState } from "react";
import { changesOf, listJournal, undoChange, undoMany, undoSummary, type Change } from "../../../lib/agent/journal";
import { onPresence, tellPresence } from "../../../lib/agent/presence/bus";
import { formatTime } from "../../../lib/dates";

function clock(iso: string): string {
  return formatTime(iso, { local: true });
}

/**
 * What a run changed in the owner's drafts, with Undo and Redo (docs/AGENT-PLAN.md §56, board section 34). The list lives in
 * the database, so it is the same after a reload. Undo is refused, with the reason, when the passage was edited since.
 */
export default function Changes({ run }: { run: string }) {
  const [changes, setChanges] = useState<Change[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ head: string; text: string } | null>(null);
  const [summary, setSummary] = useState<{ text: string; warn: boolean } | null>(null);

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

  // The editor's banner undid or redid this run: show what stands now.
  useEffect(() => onPresence((event) => void (event.t === "journal" && event.from === "banner" && event.run === run && load())), [run, load]);

  if (changes.length === 0) return null;

  const press = async (change: Change) => {
    setBusy(change.head);
    setProblem(null);
    setSummary(null);
    try {
      await undoChange(change.head);
      tellPresence({ t: "journal", run, from: "card" });
    } catch (error) {
      setProblem({ head: change.head, text: error instanceof Error ? error.message : "That couldn't be undone." });
    }
    await load();
    setBusy(null);
  };

  // Everything still in effect that can be taken back, oldest first. "Undo" takes the newest, "Undo to here" a change and
  // everything after it, "Undo run" all of them.
  const inEffect = changes.filter((change) => change.inEffect && change.canUndo);
  const pressMany = async (group: Change[]) => {
    setBusy("group");
    setProblem(null);
    const { done, skipped } = await undoMany(group);
    if (done.length > 0) tellPresence({ t: "journal", run, from: "card" });
    setSummary({ text: undoSummary(done, skipped), warn: skipped.length > 0 });
    await load();
    setBusy(null);
  };
  const buttonFor = (change: Change) => {
    if (!change.canUndo) return null;
    if (!change.inEffect) return { text: "Redo", act: () => press(change) };
    if (change === inEffect[inEffect.length - 1]) return { text: "Undo", act: () => press(change) };
    return { text: "Undo to here", act: () => pressMany(inEffect.slice(inEffect.indexOf(change))) };
  };

  return (
    <div className="ag-hs" role="group" aria-label="What changed">
      <div className="g">
        <span>What changed</span>
        <span className="sp" />
        <span>kept in the database</span>
      </div>
      {inEffect.length > 1 && (
        <div className="g run">
          <span>{inEffect.length} changes</span>
          <span className="sp" />
          <button className="k-btn xs" type="button" disabled={busy !== null} onClick={() => void pressMany(inEffect)}>
            Undo run
          </button>
        </div>
      )}
      {summary && (
        <div className={`e${summary.warn ? " cf" : ""}`} role={summary.warn ? "alert" : "status"}>
          <span className={`ag-sv${summary.warn ? " w" : ""}`} />
          <span>{summary.text}</span>
        </div>
      )}
      {changes.map((change) => {
        const button = buttonFor(change);
        return (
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
            {button && (
              <button className="k-btn xs" type="button" disabled={busy !== null} onClick={() => void button.act()}>
                {button.text}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
