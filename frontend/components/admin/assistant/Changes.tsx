"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { AgentRefused } from "../../../lib/agent/client";
import { changesOf, listJournal, undoChange, undoMany, undoSummary, type Change } from "../../../lib/agent/journal";
import { undoRefusedProblem, type Problem } from "../../../lib/agent/messages";
import { notify } from "../../../lib/agent/notify";
import { onPresence, tellPresence } from "../../../lib/agent/presence/bus";
import { formatTime } from "../../../lib/dates";
import { dismissToast } from "../../../lib/toast";
import Notice from "./Notice";

function clock(iso: string): string {
  return formatTime(iso, { local: true });
}

/** A change keeps this name through every undo and redo, while its head moves. */
const nameOf = (change: Change) => `${change.slug} ${change.at}`;

/**
 * What a run changed in the owner's drafts, with Undo and Redo (docs/AGENT-PLAN.md §56, board section 34). The list lives in
 * the database, so it is the same after a reload. Undo is refused, with the reason, when the passage was edited since.
 */
export default function Changes({ run }: { run: string }) {
  const [changes, setChanges] = useState<Change[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ change: Change; problem: Problem } | null>(null);
  // The toast a change last raised, taken down when that change is pressed again so it cannot say the opposite of the list.
  const told = useRef(new Map<string, number>());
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
    const name = nameOf(change);
    const earlier = told.current.get(name);
    if (earlier !== undefined) dismissToast(earlier);
    setBusy(change.head);
    setRefused(null);
    setSummary(null);
    try {
      const written = await undoChange(change.head);
      tellPresence({ t: "journal", run, from: "card" });
      const said = change.inEffect ? "change_undone" : "change_redone";
      const redo = () => void press({ ...change, head: written.id, inEffect: false });
      told.current.set(name, notify({ id: said, vars: { label: change.label } }, change.inEffect ? { redo } : {}));
    } catch (error) {
      setRefused({ change, problem: error instanceof AgentRefused ? undoRefusedProblem(error.message) : { id: "undo_failed" } });
    }
    await load();
    setBusy(null);
  };

  // Everything still in effect that can be taken back, oldest first. "Undo" takes the newest, "Undo to here" a change and
  // everything after it, "Undo run" all of them.
  const inEffect = changes.filter((change) => change.inEffect && change.canUndo);
  const pressMany = async (group: Change[]) => {
    setBusy("group");
    setRefused(null);
    const { done, skipped } = await undoMany(group);
    if (done.length > 0) tellPresence({ t: "journal", run, from: "card" });
    setSummary({ text: undoSummary(done, skipped), warn: skipped.length > 0 });
    await load();
    setBusy(null);
  };
  // `group` is what one press takes back together; without it the press is for this change alone.
  const buttonFor = (change: Change): { text: string; group?: Change[] } | null => {
    if (!change.canUndo) return null;
    if (!change.inEffect) return { text: "Redo" };
    if (change === inEffect[inEffect.length - 1]) return { text: "Undo" };
    return { text: "Undo to here", group: inEffect.slice(inEffect.indexOf(change)) };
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
        const problem = refused && nameOf(refused.change) === nameOf(change) ? refused.problem : null;
        return (
          <Fragment key={nameOf(change)}>
            <div className={`e${change.inEffect ? "" : " undone"}${problem ? " cf" : ""}`}>
              <span className={`ag-sv${change.inEffect ? "" : " i"}`} />
              <span>
                <b>{change.label}</b>
                <small>
                  {change.slug} · {clock(change.at)}
                  {change.inEffect ? "" : " · undone"}
                </small>
              </span>
              {button && (
                <button className="k-btn xs" type="button" disabled={busy !== null} onClick={() => void (button.group ? pressMany(button.group) : press(change))}>
                  {button.text}
                </button>
              )}
            </div>
            {problem && <Notice problem={problem} steps={{ retry: () => void press(change) }} />}
          </Fragment>
        );
      })}
    </div>
  );
}
