/**
 * The Calendar's week view (board 32, M329): seven columns by hour. Pure maths for where a time sits
 * in a column, which times snap to, and where the readers' best slots are.
 */
import type { PublishingSlot } from "./admin/types";
import { dayKey, localSlot, parseDayKey } from "./publishingCalendar";
import { formatWallTime, weekColumn } from "./dates";

export const FIRST_HOUR = 7;
/** The last hour that is drawn; the column ends at the end of it. */
export const LAST_HOUR = 20;
export const HOUR_PX = 32;
export const SNAP_MINUTES = 15;
/** How tall a post's block is, in minutes, so a title fits in it. */
export const BLOCK_MINUTES = 75;

const MINUTES_FIRST = FIRST_HOUR * 60;
const MINUTES_LAST = (LAST_HOUR + 1) * 60 - SNAP_MINUTES;

export const hours = (): number[] => Array.from({ length: LAST_HOUR - FIRST_HOUR + 1 }, (_, i) => FIRST_HOUR + i);
export const columnHeight = (): number => (LAST_HOUR - FIRST_HOUR + 1) * HOUR_PX;

/** Minutes since midnight of a local time. */
export function minutesOf(iso: string): number {
  const at = new Date(iso);
  return at.getHours() * 60 + at.getMinutes();
}

/** Where a mark at `minutes` is drawn: its own place, or the first or last row when the grid does not reach it. */
export function drawnMinutes(minutes: number): number {
  return Math.min(Math.max(minutes, MINUTES_FIRST), LAST_HOUR * 60);
}

/** The hours a day's agenda lists: the grid's, plus any other that holds something. */
export function agendaHours(occupied: number[]): number[] {
  return [...new Set([...hours(), ...occupied])].sort((a, b) => a - b);
}

/** Pixels from the top of the column; times before the first hour or after the last sit at the edge. */
export function offsetOf(minutes: number): number {
  const clamped = Math.min(Math.max(minutes, MINUTES_FIRST), (LAST_HOUR + 1) * 60);
  return ((clamped - MINUTES_FIRST) / 60) * HOUR_PX;
}

/** The time a pointer at `offset` pixels from the top means, snapped to a quarter hour and kept inside the column. */
export function minutesAt(offset: number): number {
  const raw = MINUTES_FIRST + (offset / HOUR_PX) * 60;
  const snapped = Math.round(raw / SNAP_MINUTES) * SNAP_MINUTES;
  return Math.min(Math.max(snapped, MINUTES_FIRST), MINUTES_LAST);
}

/** `minutes` after midnight on the local day `key`, as RFC 3339. */
export function timeOnDayAt(key: string, minutes: number): string {
  const day = parseDayKey(key);
  day.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return day.toISOString();
}

export function clock(minutes: number): string {
  return formatWallTime(Math.floor(minutes / 60), minutes % 60);
}

export type SlotBand = { column: number; hour: number; lift: number };

/** The best slots in local time: `column` 0 is the first day of the owner's week. */
export function slotBands(slots: PublishingSlot[]): SlotBand[] {
  return slots
    .map(localSlot)
    .map((local, index) => ({ column: weekColumn(local.weekday % 7), hour: local.hour, lift: slots[index].lift_percent }));
}

/** How much better than usual a post at this time on this day does, when it lands in a best-slot hour. */
export function liftAt(key: string, minutes: number, slots: PublishingSlot[]): number | null {
  const weekday = weekColumn(parseDayKey(key).getDay());
  const hour = Math.floor(minutes / 60);
  return slotBands(slots).find((band) => band.column === weekday && band.hour === hour)?.lift ?? null;
}

export type Lane = { lane: number; lanes: number };

/**
 * Side-by-side lanes for blocks that overlap in time (a block lasts `BLOCK_MINUTES`), so two posts
 * on the same morning are both readable. Returns one entry per input, in the same order.
 */
export function laneLayout(starts: number[]): Lane[] {
  const order = starts.map((start, index) => ({ start, index })).sort((a, b) => a.start - b.start || a.index - b.index);
  const result: Lane[] = starts.map(() => ({ lane: 0, lanes: 1 }));
  let cluster: { start: number; index: number }[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const laneEnds: number[] = [];
    for (const item of cluster) {
      let lane = laneEnds.findIndex((end) => end <= item.start);
      if (lane === -1) lane = laneEnds.length;
      laneEnds[lane] = item.start + BLOCK_MINUTES;
      result[item.index].lane = lane;
    }
    for (const item of cluster) result[item.index].lanes = laneEnds.length;
    cluster = [];
  };
  for (const item of order) {
    if (cluster.length && item.start >= clusterEnd) flush();
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.start + BLOCK_MINUTES);
  }
  if (cluster.length) flush();
  return result;
}

/** A suggested time the week draws as a dashed ghost: the engine's calendar finding, placed on this week's grid. */
export type GhostSlot = { key: string; minutes: number; headline: string };

/**
 * The engine names a slot by its UTC hour (`2026-12-29T18:00`); the grid is in local time, so the hour is converted
 * before it is matched to a day. Slots outside the shown week are left out.
 */
export function ghostSlots(findings: { subject: { kind: string; id: string }; headline: string }[], dayKeys: string[]): GhostSlot[] {
  const placed: GhostSlot[] = [];
  for (const finding of findings) {
    if (finding.subject.kind !== "slot") continue;
    const at = new Date(`${finding.subject.id}:00Z`);
    if (Number.isNaN(at.getTime())) continue;
    const key = dayKey(at);
    if (!dayKeys.includes(key)) continue;
    placed.push({ key, minutes: at.getHours() * 60 + at.getMinutes(), headline: finding.headline });
  }
  return placed;
}

/**
 * What a link into the Calendar asks to see (`?at=` a moment, `?view=week`): the week view, on that moment's local day
 * when one is named. `null` for a plain visit.
 */
export function calendarLink(params: URLSearchParams): { day: string | null } | null {
  const at = new Date(params.get("at") ?? "");
  if (!Number.isNaN(at.getTime())) return { day: dayKey(at) };
  return params.get("view") === "week" ? { day: null } : null;
}
