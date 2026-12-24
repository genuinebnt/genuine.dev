import { useSyncExternalStore } from "react";
import { DAY_MS, formatDay, getTimeSettings, weekdayName } from "./dates";
import { createListeners } from "./listeners";
import { storedRecord } from "./storedRecord";

/**
 * When this reader was last here, kept in their own browser and never sent anywhere, so "new" can mean new to them.
 * A visit is a day: coming back after lunch is still the same one.
 */

const STORAGE_KEY = "folio-last-visit";
/** Reading past midnight is one visit, so a new day also needs a pause before it. */
const AWAY_MS = 60 * 60 * 1000;

/** `seen` is the last time the reader was here, `since` the end of the visit before this one; `null` on a first visit. */
export type Visit = { seen: number; since: number | null };

/** The reader's own days: the owner's chosen zone is for the owner's screens. */
const own = () => ({ local: true, settings: { ...getTimeSettings(), time_zone: "" } });
const ownDay = (at: number) => {
  const date = new Date(at);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
};

/** The visit going on at `now`, after the one kept `before`. */
export function visitAt(before: Visit | null, now: number): Visit {
  if (!before) return { seen: now, since: null };
  const cameBack = now - before.seen >= AWAY_MS && ownDay(now) !== ownDay(before.seen);
  return { seen: now, since: cameBack ? before.seen : before.since };
}

/** The last visit as seen from this one: when it ended, and when this one was noted. */
export type LastVisit = { since: number; now: number };

/** The day of the last visit in words: "yesterday", "Monday" within the week, else "3 Nov". */
export function sinceDay({ since, now }: LastVisit): string {
  const days = ownDay(now) - ownDay(since);
  if (days <= 1) return "yesterday";
  return days < 7 ? weekdayName(new Date(since).getDay(), "long") : formatDay(since, { ...own(), year: "auto" });
}

/** "since you were here on Monday", for a sentence. */
export function sinceVisit(visit: LastVisit): string {
  const day = sinceDay(visit);
  return `since you were here ${day === "yesterday" ? day : `on ${day}`}`;
}

function readVisit(): Visit | null {
  try {
    const { seen, since } = storedRecord(localStorage.getItem(STORAGE_KEY));
    return typeof seen === "number" ? { seen, since: typeof since === "number" ? since : null } : null;
  } catch {
    return null;
  }
}

let last: LastVisit | null = null;

function note(): void {
  const visit = visitAt(readVisit(), Date.now());
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(visit));
  } catch {
    // Private mode: every visit is a first one.
  }
  if (visit.since === (last?.since ?? null)) return;
  last = visit.since === null ? null : { since: visit.since, now: visit.seen };
  visits.tell();
}

const visits = createListeners({
  start: () => {
    note();
    document.addEventListener("visibilitychange", note);
  },
  stop: () => document.removeEventListener("visibilitychange", note),
});

/** The reader's last visit; `null` on the server, and for someone who is here for the first time. */
export function useLastVisit(): LastVisit | null {
  return useSyncExternalStore(visits.subscribe, () => last, () => null);
}
