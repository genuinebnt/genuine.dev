/** Footer data (`GET /api/footer`) and the wording built from it. */

import { API, type PostItem } from "./api";
import { postPath } from "./cmsPages";
import { formatDay, monthName } from "./dates";
import { deriveTopic, type Topic } from "./topic";

export type FooterSummary = {
  subscribers: number;
  posts_last_90_days: number;
  latest: PostItem | null;
  /** Posts of the last 365 days, oldest first. */
  year: PostItem[];
};

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** "about two a month" from the last 90 days of posts, or null when nothing went out. */
export function publishingCadence(postsLast90Days: number): string | null {
  if (postsLast90Days <= 0) return null;
  const perMonth = Math.round(postsLast90Days / 3);
  if (perMonth < 1) return "every month or two";
  return `about ${NUMBER_WORDS[perMonth] ?? perMonth} a month`;
}

/** The tagline split so its last word can carry the RGB treatment. */
export function splitTagline(tagline: string): { lead: string; last: string } {
  const trimmed = tagline.trim();
  const cut = trimmed.lastIndexOf(" ");
  return cut < 0 ? { lead: "", last: trimmed } : { lead: trimmed.slice(0, cut + 1), last: trimmed.slice(cut + 1) };
}

/** `GET /api/footer`, or null when the API doesn't answer: callers are decoration and must never take a page down. */
export async function loadFooterSummary(): Promise<FooterSummary | null> {
  try {
    const res = await fetch(`${API}/api/footer`, { cache: "no-store" });
    return res.ok ? ((await res.json()) as FooterSummary) : null;
  } catch {
    return null;
  }
}

/** One post on the footer's timeline. `x`, `base` and `height` are fractions of the track. */
export type TapeMark = {
  href: string;
  title: string;
  summary: string | null;
  topic: string;
  /** "29 min · 22 Dec · part 1". */
  facts: string;
  x: number;
  base: number;
  height: number;
};

export type TapeTopic = { key: string; label: string; posts: number };

/** `slots` is how many places along the track a bar can stand, so bars can be sized never to touch. */
export type Tape = { marks: TapeMark[]; slots: number; months: { label: string; x: number }[]; topics: TapeTopic[] };

const DAY = 86_400_000;
/** A young blog still gets a track long enough to read as time passing. */
const SHORTEST_DAYS = 90;
/** A phone's track has room for this many bars side by side; a longer history puts several days in each. */
const MOST_SLOTS = 90;
/** Reading minutes beyond these draw no shorter or taller, so one long read can't flatten the rest. */
const MINUTES = { least: 8, most: 40 };

/**
 * The last year of posts laid out by date: a bar per post, as tall as its reading time, stacked
 * when posts share a slot. The track runs from the first of them to `now`.
 */
export function buildTape(posts: PostItem[], topics: Pick<Topic, "key" | "label">[], now: Date): Tape {
  const today = Math.floor(now.getTime() / DAY);
  const dated = posts.flatMap((post) =>
    post.date ? [{ post, day: Math.min(Math.floor(Date.parse(post.date) / DAY), today) }] : [],
  );
  if (dated.length === 0) return { marks: [], slots: 0, months: [], topics: [] };
  dated.sort((a, b) => a.day - b.day);

  const first = Math.min(dated[0].day, today - SHORTEST_DAYS + 1);
  const span = Math.ceil((today - first + 1) / MOST_SLOTS);
  const slots = Math.ceil((today - first + 1) / span);
  // Counted back from today, so the last slot is always a whole one.
  const slot = (day: number) => slots - 1 - Math.floor((today - day) / span);
  const at = (day: number) => slot(day) / (slots - 1);
  const size = (post: PostItem) => Math.min(MINUTES.most, Math.max(MINUTES.least, post.reading_min));

  const stacks = new Map<number, number>();
  for (const { post, day } of dated) stacks.set(slot(day), (stacks.get(slot(day)) ?? 0) + size(post));
  const tallest = Math.max(MINUTES.most, ...stacks.values());

  const filled = new Map<number, number>();
  const counts = new Map<string, number>();
  const marks = dated.map(({ post, day }) => {
    const base = filled.get(slot(day)) ?? 0;
    filled.set(slot(day), base + size(post));
    const topic = deriveTopic(post.metadata);
    if (topic) counts.set(topic, (counts.get(topic) ?? 0) + 1);
    const part = post.series ? `part ${post.series.part}` : null;
    return {
      href: postPath(post.slug),
      title: post.title,
      summary: post.summary ?? null,
      topic,
      facts: [`${post.reading_min} min`, formatDay(post.date!), part].filter(Boolean).join(" · "),
      x: at(day),
      base: base / tallest,
      height: size(post) / tallest,
    };
  });

  return {
    marks,
    slots,
    months: monthStarts(first, today).map((day) => ({ label: monthName(new Date(day * DAY).getUTCMonth() + 1, "short"), x: at(day) })),
    topics: [...counts]
      .map(([key, posts]) => ({ key, posts, label: topics.find((t) => t.key === key)?.label ?? key }))
      .sort((a, b) => b.posts - a.posts),
  };
}

/** The first day of every month that starts within `first..last` (days since 1970). */
function monthStarts(first: number, last: number): number[] {
  const starts: number[] = [];
  const from = new Date(first * DAY);
  for (let month = from.getUTCMonth(); ; month += 1) {
    const day = Date.UTC(from.getUTCFullYear(), month, 1) / DAY;
    if (day > last) return starts;
    if (day >= first) starts.push(day);
  }
}

/**
 * The mark a pointer at (`fx`, `fy`) means, both 0..1 from the track's start and baseline: the
 * nearest slot, then the bar of that slot's stack closest to the pointer's height.
 */
export function nearestMark(marks: Pick<TapeMark, "x" | "base" | "height">[], fx: number, fy: number): number {
  let best = 0;
  let bestX = Infinity;
  let bestY = Infinity;
  marks.forEach((mark, i) => {
    const dx = Math.abs(mark.x - fx);
    const dy = fy < mark.base ? mark.base - fy : Math.max(0, fy - (mark.base + mark.height));
    if (dx < bestX || (dx === bestX && dy < bestY)) [best, bestX, bestY] = [i, dx, dy];
  });
  return best;
}
