import { DAY_MS, formatDay } from "../dates";
import { builtOn, type Change, type ChangedRun } from "./journal";

/** What a run changed, oldest first, by run. A run that is not there is still being read. */
export type ChangesByRun = Record<string, Change[]>;

/** The runs of one day, the latest first. */
export type ChangedDay = { label: string; runs: ChangedRun[] };

const midnight = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();

/** Draws the lines between days in a list that is already newest first. */
export function byDay(runs: ChangedRun[], now: Date): ChangedDay[] {
  const today = midnight(now);
  const days: ChangedDay[] = [];
  for (const run of runs) {
    const at = midnight(new Date(run.last_at));
    // Rounded, because a day with a clock change is an hour longer or shorter.
    const ago = Math.round((today - at) / DAY_MS);
    const label = ago <= 0 ? "Today" : ago === 1 ? "Yesterday" : formatDay(run.last_at, { local: true, year: "auto", now });
    const last = days.at(-1);
    if (last?.label === label) last.runs.push(run);
    else days.push({ label, runs: [run] });
  }
  return days;
}

/** What Undo would take back of a run: what stands and has a way back. */
export const undoable = (changes: Change[] | undefined): Change[] => (changes ?? []).filter((change) => change.inEffect && change.canUndo);

/** The changes the ticked runs would take back, oldest first, as `undoMany` wants them. */
export function tickedChanges(ticked: ReadonlySet<string>, changes: ChangesByRun): Change[] {
  return [...ticked].flatMap((run) => undoable(changes[run])).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** A later change that stands on `change` and is not in `taken`: `change` cannot go back without it. */
export function standsOn(change: Change, taken: ReadonlySet<Change>, changes: ChangesByRun): { run: string; change: Change } | null {
  for (const [run, made] of Object.entries(changes)) {
    const found = undoable(made).find((later) => Date.parse(later.at) > Date.parse(change.at) && !taken.has(later) && builtOn(later, change));
    if (found) return { run, change: found };
  }
  return null;
}

/** The run that has to be ticked too before everything ticked can go back, if there is one. */
export function alsoNeeded(ticked: ReadonlySet<string>, changes: ChangesByRun): string | null {
  const taken = new Set(tickedChanges(ticked, changes));
  for (const change of taken) {
    const later = standsOn(change, taken, changes);
    if (later && !ticked.has(later.run)) return later.run;
  }
  return null;
}
