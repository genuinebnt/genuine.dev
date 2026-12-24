"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AgentRefused } from "../../../lib/agent/client";
import { changesOf, listJournal, undoChange, undoMany, undoSummary, type Change } from "../../../lib/agent/journal";
import { undoRefusedProblem, type Problem } from "../../../lib/agent/messages";
import { onPresence, tellPresence } from "../../../lib/agent/presence/bus";
import { TOPICS } from "../../../lib/live/changes";
import { useSiteChanges } from "../../../hooks/useSiteChanges";
import { formatTime } from "../../../lib/dates";
import Closable from "./Closable";
import { useStamped } from "./useStamped";
import Notice from "./Notice";

function clock(iso: string): string {
  return formatTime(iso, { local: true });
}

/** A change keeps this name through every undo and redo, while its head moves. */
export const nameOf = (change: Change) => `${change.slug} ${change.at}`;

/** One change: what it did, where and when, whether it stands, and its button. */
export function ChangeLine({ change, warn = false, note, children }: { change: Change; warn?: boolean; /** Said in place of where and when. */ note?: string; children?: ReactNode }) {
  return (
    <div className={`e${change.inEffect ? "" : " undone"}${warn ? " cf" : ""}`}>
      <span className={`ag-sv${warn ? " w" : change.inEffect ? "" : " i"}`} />
      <span>
        <b>{change.label}</b>
        <small>{note ?? `${change.slug} · ${clock(change.at)}${change.inEffect ? "" : " · undone"}`}</small>
      </span>
      {children}
    </div>
  );
}

/**
 * What the assistant changed in the owner's drafts, with Undo and Redo (docs/AGENT-PLAN.md §56, board section 34). The list lives in
 * the database, so it is the same after a reload. Undo is refused, with the reason, when the passage was edited since.
 */
export default function Changes({
  runs,
  live = false,
  stamp,
  bare = false,
  onAdded,
}: {
  /** Whose changes are listed: one run under its answer, several where changes of many were accepted together. */
  runs: string[];
  /** More may still come: the list is read again when the assistant changes something. */
  live?: boolean;
  /** The list is read again whenever this differs, e.g. as the run's steps finish. */
  stamp?: string;
  /** Without its head, where the changes stand right under what asked for them. */
  bare?: boolean;
  /** A change joined a list that was already on screen, so the place it is in can bring its Undo into view. */
  onAdded?: () => void;
}) {
  const [changes, setChanges] = useState<Change[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [refused, setRefused] = useStamped<{ change: Change; problem: Problem }>();
  /** The list shows what a press did; someone who cannot see it is told. */
  const [spoken, setSpoken] = useState("");
  const [summary, setSummary] = useState<{ text: string; warn: boolean } | null>(null);

  const names = runs.join(" ");
  const tellOthers = () => runs.forEach((run) => tellPresence({ t: "journal", run, from: "card" }));
  const known = useRef(live ? 0 : Infinity);
  const added = useRef(onAdded);
  useEffect(() => {
    added.current = onAdded;
  });

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const entries = (await Promise.all(names.split(" ").map((run) => listJournal(run, signal)))).flat();
      const listed = changesOf(entries.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)));
      setChanges(listed);
      if (listed.length > known.current) requestAnimationFrame(() => added.current?.());
      known.current = listed.length;
    } catch {
      // The list is a convenience under the answer; a failed load shows nothing rather than an error under every turn.
    }
  }, [names]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, stamp]);
  useSiteChanges(TOPICS, () => live && load());

  // The editor's banner undid or redid this run: show what stands now.
  useEffect(() => onPresence((event) => void (event.t === "journal" && event.from === "banner" && names.split(" ").includes(event.run) && load())), [names, load]);

  if (changes.length === 0) return null;

  const press = async (change: Change) => {
    setBusy(change.head);
    setRefused(null);
    setSummary(null);
    try {
      await undoChange(change.head);
      tellOthers();
      setSpoken(`${change.inEffect ? "Undone" : "Made again"}: ${change.label}`);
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
    if (done.length > 0) tellOthers();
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
      <span className="k-spoken" role="status">
        {spoken}
      </span>
      {!bare && (
        <div className="g">
          <span>What changed</span>
          <span className="sp" />
          <span>kept in the database</span>
        </div>
      )}
      {inEffect.length > 1 && (
        <div className="g run">
          <span>{inEffect.length} changes</span>
          <span className="sp" />
          <button className="k-btn xs" type="button" disabled={busy !== null} onClick={() => void pressMany(inEffect)}>
            {runs.length > 1 ? "Undo all" : "Undo run"}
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
        const failed = refused && nameOf(refused.what.change) === nameOf(change) ? refused : null;
        return (
          <Fragment key={nameOf(change)}>
            <ChangeLine change={change} warn={failed !== null}>
              {button && (
                <button className="k-btn xs" type="button" disabled={busy !== null} onClick={() => void (button.group ? pressMany(button.group) : press(change))}>
                  {button.text}
                </button>
              )}
            </ChangeLine>
            {failed && (
              <Closable name={`undo ${nameOf(change)} ${failed.at}`}>
                <Notice problem={failed.what.problem} steps={{ retry: () => void press(change) }} />
              </Closable>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
