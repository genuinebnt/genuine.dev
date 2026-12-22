import { formatDay } from "../../lib/dates";

/** How long ago `seconds` (Unix) was, in words; a date once it is more than a day. */
export function ago(seconds: number): string {
  const s = Math.max(0, Date.now() / 1000 - seconds);
  if (s < 60) return `${Math.round(s)} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return formatDay(seconds * 1000, { local: true });
}
