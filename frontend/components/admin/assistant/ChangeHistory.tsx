"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { alsoNeeded, byDay, standsOn, tickedChanges, undoable, type ChangesByRun } from "../../../lib/agent/changeHistory";
import { handToAssistant } from "../../../lib/agent/dock";
import { CHANGED_RUNS_PAGE, changesOf, listChangedRuns, listJournal, shorten, undoMany, type Change, type ChangedRun } from "../../../lib/agent/journal";
import { onPresence, tellPresence } from "../../../lib/agent/presence/bus";
import { formatTime } from "../../../lib/dates";
import { failureWords } from "../../../lib/failureWords";
import { plural } from "../../../lib/plural";
import { HeaderPlace } from "../../header/HeaderPlace";
import { Checkbox } from "../../ui/Checkbox";
import RefreshButton from "../../ui/RefreshButton";
import { ChangeLine, nameOf } from "./Changes";
import ErrorNote from "../../ui/ErrorNote";
import { RowsWaiting } from "@/components/ui/Skeleton";

const nameOfRun = (item: ChangedRun) => item.question ?? (item.routine ? `Routine “${item.routine}”` : "Outside a conversation");

/**
 * Everything the assistant changed, across every conversation and routine, by day with the latest first (docs/AGENT-PLAN.md §56,
 * board UndoAndCompare.html). Answers are ticked, one by one or a day at once, and one button takes them all back, newest first;
 * one change alone has its own Undo and Redo.
 */
export default function ChangeHistory() {
  const router = useRouter();
  const pathname = usePathname();
  const [runs, setRuns] = useState<ChangedRun[] | null>(null);
  const [changes, setChanges] = useState<ChangesByRun>({});
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [working, setWorking] = useState(false);
  /** Why a change was left as it is, by its name; it stands under the change until the next press. */
  const [kept, setKept] = useState<Record<string, string>>({});
  /** What the last press on the bar took back, for "Put them back". */
  const [last, setLast] = useState<{ done: Change[]; left: number } | null>(null);
  /** The list shows what a press on one change did; someone who cannot see it is told. */
  const [spoken, setSpoken] = useState("");

  const readChanges = useCallback(async (of: string[], signal?: AbortSignal) => {
    const read = await Promise.all(of.map(async (run) => [run, changesOf(await listJournal(run, signal))] as const));
    setChanges((known) => ({ ...known, ...Object.fromEntries(read) }));
  }, []);

  const load = useCallback(
    async (after?: ChangedRun, signal?: AbortSignal) => {
      setLoading(true);
      try {
        const page = await listChangedRuns(after, signal);
        await readChanges(page.map((item) => item.run), signal);
        setRuns((shown) => (after && shown ? [...shown, ...page] : page));
        setMore(page.length === CHANGED_RUNS_PAGE);
        setFailed(null);
      } catch (error) {
        if (!signal?.aborted) setFailed(failureWords(error, "The changes couldn’t be loaded. Try again in a moment."));
      }
      setLoading(false);
    },
    [readChanges],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(undefined, controller.signal);
    return () => controller.abort();
  }, [load]);

  // The editor's banner or an answer's own list undid something of a run that is on screen: show what stands now.
  useEffect(() => onPresence((event) => void (event.t === "journal" && changes[event.run] && readChanges([event.run]).catch(() => undefined))), [changes, readChanges]);

  const days = useMemo(() => byDay(runs ?? [], new Date()), [runs]);
  const selected = tickedChanges(ticked, changes);
  const answers = [...ticked].filter((run) => undoable(changes[run]).length > 0).length;
  const places = new Set(selected.map((change) => change.slug)).size;
  const missing = alsoNeeded(ticked, changes);
  const runNamed = (id: string) => runs?.find((item) => item.run === id);

  const tick = (some: string[], on: boolean) => {
    setLast(null);
    setTicked((now) => {
      const next = new Set(now);
      for (const run of some) if (on) next.add(run);
      else next.delete(run);
      return next;
    });
  };

  /** Takes `some` back, or puts them in again where they were taken back, and says under each one that was left why it was. */
  const press = async (some: Change[]) => {
    setWorking(true);
    setKept({});
    const taken = new Set(some);
    const { done, skipped } = await undoMany(some);
    const reasons = skipped.map(({ change, reason }) => {
      const later = change.inEffect ? standsOn(change, taken, changes) : null;
      const by = later && runNamed(later.run);
      return [nameOf(change), by ? `Left as it is: “${shorten(nameOfRun(by))}” changed it later.` : `Left as it is: ${reason}`] as const;
    });
    setKept(Object.fromEntries(reasons));
    const names = new Set(some.map(nameOf));
    const touched = Object.keys(changes).filter((run) => changes[run].some((change) => names.has(nameOf(change))));
    touched.forEach((run) => tellPresence({ t: "journal", run, from: "card" }));
    await readChanges(touched).catch((error: unknown) => setFailed(failureWords(error, "The changes couldn’t be loaded. Try again in a moment.")));
    setWorking(false);
    return { done, left: skipped.length };
  };

  const pressOne = async (change: Change) => {
    setLast(null);
    const { done } = await press([change]);
    setSpoken(done.length > 0 ? `${change.inEffect ? "Undone" : "Made again"}: ${change.label}` : "");
  };
  const undoTicked = async () => {
    const result = await press(selected);
    setTicked(new Set());
    setLast(result);
  };
  const putBack = async (done: Change[]) => {
    setLast(null);
    await press(done);
  };

  return (
    <div className="ag-page ag-inbox">
      <HeaderPlace here="Assistant" />
      <span className="k-spoken" role="status">
        {spoken}
      </span>
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb">
            <Link href="/admin/assistant">Assistant</Link>
            <i>/</i>
            <span>Changes</span>
          </div>
          <h1 className="ly-h1">Changes</h1>
          <p className="ly-sub">What the assistant changed, across all your conversations. Undo puts back what was there, unless you edited it since.</p>
        </div>
        <RefreshButton onRefresh={() => load()} />
      </div>
      {failed && (
        <ErrorNote>
          {failed}
        </ErrorNote>
      )}
      {runs === null && !failed && <RowsWaiting of="the changes" count={4} height={56} />}
      {runs?.length === 0 && <p className="ag-cnt">Nothing yet. When the assistant changes something, it shows here with Undo.</p>}
      {days.map((day) => {
        const open = day.runs.filter((item) => undoable(changes[item.run]).length > 0).map((item) => item.run);
        const all = open.every((run) => ticked.has(run));
        return (
          <section key={day.label} className="ag-dayset">
            <div className="ag-day">
              <h2>{day.label}</h2>
              {open.length > 1 && (
                <button type="button" disabled={working} onClick={() => tick(open, !all)}>
                  {all ? "Untick all" : `Tick all ${open.length}`}
                </button>
              )}
            </div>
            {day.runs.map((item) => {
              const { thread, run } = item;
              const name = nameOfRun(item);
              const on = ticked.has(run);
              return (
                <div key={run} className={`ag-hs ag-tk${on ? " on" : ""}`} role="group" aria-label={name}>
                  <div className="top">
                    {open.includes(run) ? (
                      <Checkbox checked={on} disabled={working} onChange={(next) => tick([run], next)}>
                        <span>{name}</span>
                      </Checkbox>
                    ) : (
                      <span className="nm">
                        <span>{name}</span>
                      </span>
                    )}
                    <time dateTime={item.last_at}>{formatTime(item.last_at, { local: true })}</time>
                    {thread && (
                      <button type="button" className="k-btn xs ghost" aria-label={`Open the conversation: ${name}`} onClick={() => handToAssistant({ thread }, pathname, (href) => router.push(href))}>
                        Open
                      </button>
                    )}
                  </div>
                  {(changes[run] ?? []).map((change) => (
                    <ChangeLine key={nameOf(change)} change={change} warn={nameOf(change) in kept} note={kept[nameOf(change)]}>
                      {change.canUndo && (
                        <button type="button" className="k-btn xs" disabled={working} onClick={() => void pressOne(change)}>
                          {change.inEffect ? "Undo" : "Redo"}
                        </button>
                      )}
                    </ChangeLine>
                  ))}
                </div>
              );
            })}
          </section>
        );
      })}
      {more && (
        <button type="button" className="k-btn sm" disabled={loading} onClick={() => void load(runs?.at(-1))}>
          Show earlier
        </button>
      )}
      {selected.length > 0 ? (
        <div className="ag-bar" role="group" aria-label="What is ticked">
          {missing && runNamed(missing) && (
            <div className="also" role="status">
              <p>“{shorten(nameOfRun(runNamed(missing)!))}” changed the same thing later, so this can’t go back without it.</p>
              <button type="button" className="k-btn" disabled={working} onClick={() => tick([missing], true)}>
                Take it too
              </button>
            </div>
          )}
          <div>
            <p role="status">
              {plural(answers, "answer")} ticked
              <small>
                {plural(selected.length, "change")} in {plural(places, "place")}
              </small>
            </p>
            <button type="button" className="k-btn ghost" disabled={working} onClick={() => tick([...ticked], false)}>
              Clear
            </button>
            <button type="button" className="k-btn go" disabled={working} aria-busy={working} onClick={() => void undoTicked()}>
              {working ? "Undoing…" : `Undo ${plural(selected.length, "change")}`}
            </button>
          </div>
        </div>
      ) : (
        last && (
          <div className="ag-bar" role="group" aria-label="What was undone">
            <div>
              <p role="status">
                {plural(last.done.length, "change")} undone
                {last.left > 0 && <small>{last.left === 1 ? "1 was left as it is, and says why." : `${last.left} were left as they are, and say why.`}</small>}
              </p>
              {last.done.length > 0 && (
                <button type="button" className="k-btn" disabled={working} onClick={() => void putBack(last.done)}>
                  Put {last.done.length === 1 ? "it" : "them"} back
                </button>
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
}
