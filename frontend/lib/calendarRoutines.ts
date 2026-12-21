/**
 * The Calendar's ghost items for saved routines (docs/AGENT-PLAN.md §45, "Runs calendar"): when each switched-on
 * schedule fires, by local day. They show what the assistant will do; scheduled posts stay the Calendar's own, solid items.
 */
import { dayKey } from "./publishingCalendar";

/** One time a routine fires, as the server lists it. */
export interface RoutineRun {
  name: string;
  /** RFC 3339. */
  at: string;
}

/** The runs on each local day, earliest first. */
export function routineDays(runs: RoutineRun[]): Map<string, RoutineRun[]> {
  const byDay = new Map<string, RoutineRun[]>();
  for (const run of [...runs].sort((a, b) => a.at.localeCompare(b.at))) {
    const key = dayKey(new Date(run.at));
    byDay.set(key, [...(byDay.get(key) ?? []), run]);
  }
  return byDay;
}

/** A day cell's one line: the first routine and how many more there are ("Weekly review 08:00 +1"). */
export function routineLine(runs: RoutineRun[], time: (at: string) => string): string {
  const [first] = runs;
  if (!first) return "";
  return `${first.name} ${time(first.at)}${runs.length > 1 ? ` +${runs.length - 1}` : ""}`;
}
