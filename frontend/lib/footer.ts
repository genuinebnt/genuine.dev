/** Footer data (`GET /api/footer`) and the wording built from it. */

import type { PostItem } from "./api";

export type FooterSummary = {
  subscribers: number;
  posts_last_90_days: number;
  latest: PostItem | null;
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
