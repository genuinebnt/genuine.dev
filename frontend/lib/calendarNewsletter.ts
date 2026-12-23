import { twoDigits } from "./dates";

/** The days the digest goes out, for the Calendar's grid (board 32, M330). */

/** The local days from `nextSend` on, one per cadence step, up to and including `toKey`, with the send time as RFC 3339. */
export function digestDays(nextSend: string, cadence: "weekly" | "monthly", toKey: string): Map<string, string> {
  const days = new Map<string, string>();
  const first = new Date(nextSend);
  if (Number.isNaN(first.getTime())) return days;
  for (let step = 0; step < 60; step++) {
    const at = new Date(first);
    if (cadence === "weekly") at.setDate(first.getDate() + step * 7);
    else at.setMonth(first.getMonth() + step);
    const key = `${at.getFullYear()}-${twoDigits(at.getMonth() + 1)}-${twoDigits(at.getDate())}`;
    if (key > toKey) break;
    days.set(key, at.toISOString());
  }
  return days;
}
