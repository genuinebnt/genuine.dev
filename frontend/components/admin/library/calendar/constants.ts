import type { DayEvent } from "../../../../lib/publishingCalendar";

export const KIND_LABEL: Record<DayEvent["kind"], string> = {
  published: "PUBLISHED",
  scheduled: "SCHEDULED",
  due: "DRAFT DUE",
  idea: "IDEA",
  slot: "BEST SLOT",
};
export const KIND_COLOR: Record<DayEvent["kind"], string> = {
  published: "var(--grn)",
  scheduled: "var(--vio)",
  due: "var(--warn)",
  idea: "var(--mut)",
  slot: "var(--grn)",
};
export const LONG_DATE = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
export const SHORT_DATE = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
export const pad = (n: number) => String(n).padStart(2, "0");

/** What the Calendar drags: a scheduled post to move, a draft to schedule, or an idea to date. */
export type Dragged = { slug: string; scheduledAt: string | null };
/** The zone every time here is shown in: the browser's, named in full so "09:00" is never ambiguous. */
export const ZONE_NAME = Intl.DateTimeFormat().resolvedOptions().timeZone;
