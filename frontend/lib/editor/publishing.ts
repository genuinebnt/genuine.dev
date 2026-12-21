/** Small pure helpers behind the publish dialog. */

import type { PublishingSlot } from "../admin/types";
import { localSlot } from "../publishingCalendar";

/** The next time, after `now`, that the busiest reading slot comes round, as a
 *  local date-and-time value in the browser's zone. */
export function nextSlot(slots: PublishingSlot[], now: Date): string | null {
  const best = [...slots].sort((a, b) => b.lift_percent - a.lift_percent)[0];
  if (!best) return null;
  const { weekday, hour } = localSlot(best);
  const at = new Date(now);
  at.setMinutes(0, 0, 0);
  at.setHours(hour);
  // ISO weekday: Monday is 1, Sunday 7; JavaScript's Sunday is 0.
  const today = at.getDay() === 0 ? 7 : at.getDay();
  let days = (weekday - today + 7) % 7;
  if (days === 0 && at <= now) days = 7;
  at.setDate(at.getDate() + days);
  return toLocalInput(at);
}

export function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "Tue 09:00" for the Schedule button. */
export function shortWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = date.toLocaleDateString(undefined, { weekday: "short" });
  const time = date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day} ${time}`;
}

/** A page name from a wikilink target: `hazard-pointers` → "Hazard pointers". */
export function titleFromSlug(slug: string): string {
  const words = slug.replace(/[-_]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : slug;
}
