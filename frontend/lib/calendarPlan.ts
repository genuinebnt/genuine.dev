/**
 * The Calendar's planning rules (docs/redesign board 32): the goal meter, "Plan the month" and the
 * year strip. Pure; no assistant is involved, so the Calendar plans the same with AI switched off.
 */
import type { AdminItem } from "./admin/types";
import { dueDateOf, slotTimeOn, type CalendarWeek } from "./publishingCalendar";
import type { PublishingSlot } from "./admin/types";

export type GoalSegment = "live" | "scheduled" | "open";
export type GoalState = "met" | "on pace" | "behind" | "missed" | "open";

export type GoalMeter = {
  segments: GoalSegment[];
  state: GoalState;
  /** How far through the month today is (0 to 1), only for the month running now. */
  tick: number | null;
};

/**
 * One segment per post of the goal: live, scheduled, then still to plan; extra posts add segments
 * beyond the goal. In the running month, being below the share of the goal the elapsed days call
 * for is "behind".
 */
export function goalMeter(goal: number, live: number, scheduled: number, month: { year: number; month: number }, today: Date): GoalMeter {
  const planned = live + scheduled;
  const total = Math.max(goal, planned);
  const segments: GoalSegment[] = Array.from({ length: total }, (_, i) => (i < live ? "live" : i < planned ? "scheduled" : "open"));
  const viewed = month.year * 12 + month.month;
  const now = today.getFullYear() * 12 + today.getMonth();
  if (planned >= goal) return { segments, state: "met", tick: null };
  if (viewed < now) return { segments, state: "missed", tick: null };
  if (viewed > now) return { segments, state: "open", tick: null };
  const daysInMonth = new Date(month.year, month.month + 1, 0).getDate();
  const elapsed = today.getDate() / daysInMonth;
  return { segments, state: planned >= Math.floor(goal * elapsed) ? "on pace" : "behind", tick: elapsed };
}

/** "Goal: three a month", with the number spelled out up to ten. */
export function goalPhrase(goal: number): string {
  const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  return `${words[goal] ?? goal} a month`;
}

export type MonthPlan = { slug: string; title: string; dayKey: string; at: string; due: string | null };

/**
 * The draft to schedule next and where: the draft due soonest, else the one touched last, on the
 * first open best-slot day still ahead (or, for a due draft, the last one before its deadline).
 * `null` when there is no draft or no open best-slot day left in the month shown.
 */
export function planTheMonth(drafts: AdminItem[], weeks: CalendarWeek[], slots: PublishingSlot[], todayKey: string): MonthPlan | null {
  const posts = drafts.filter((row) => row.kind === "post" && row.status === "draft");
  if (posts.length === 0) return null;
  const byUrgency = [...posts].sort((a, b) => {
    const dueA = dueDateOf(a);
    const dueB = dueDateOf(b);
    if (dueA && dueB && dueA !== dueB) return dueA.localeCompare(dueB);
    if (dueA !== dueB) return dueA ? -1 : 1;
    return b.updated_at.localeCompare(a.updated_at);
  });
  const draft = byUrgency[0];
  const due = dueDateOf(draft);
  const open = weeks
    .flatMap((week) => week.days)
    .filter((day) => day.key >= todayKey && day.events.length === 1 && day.events[0].kind === "slot")
    .map((day) => day.key);
  const beforeDue = due ? open.filter((key) => key <= due) : open;
  const key = due && beforeDue.length > 0 ? beforeDue[beforeDue.length - 1] : open[0];
  if (!key) return null;
  return { slug: draft.slug, title: draft.title, dayKey: key, at: slotTimeOn(key, slots), due };
}

/** Posts out or scheduled in each month of `year`, January first, for the year strip. */
export function postsPerMonth(rows: AdminItem[], year: number): number[] {
  const counts = Array<number>(12).fill(0);
  for (const row of rows) {
    if (row.kind !== "post") continue;
    const at = row.status === "published" ? row.published_at : row.status === "scheduled" ? row.scheduled_at : null;
    if (!at) continue;
    const date = new Date(at);
    if (date.getFullYear() === year) counts[date.getMonth()] += 1;
  }
  return counts;
}

export type MonthMark = "live" | "scheduled" | "empty";

/** The twelve months ending with `today`'s, oldest first, for the goal tile's streak strip. */
export function recentMonths(rows: AdminItem[], today: Date): MonthMark[] {
  const posts = rows.filter((row) => row.kind === "post");
  const marks = (field: "published_at" | "scheduled_at", status: AdminItem["status"]) =>
    new Set(
      posts
        .filter((row) => row.status === status && row[field])
        .map((row) => {
          const at = new Date(row[field] as string);
          return at.getFullYear() * 12 + at.getMonth();
        }),
    );
  const live = marks("published_at", "published");
  const scheduled = marks("scheduled_at", "scheduled");
  const current = today.getFullYear() * 12 + today.getMonth();
  return Array.from({ length: 12 }, (_, i) => {
    const month = current - 11 + i;
    return live.has(month) ? "live" : scheduled.has(month) ? "scheduled" : "empty";
  });
}
