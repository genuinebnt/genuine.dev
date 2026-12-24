"use client";

import type { PostItem } from "../../lib/api";
import { sinceVisit, useLastVisit } from "../../lib/lastVisit";
import type { Sort } from "../../lib/writing";

/** What came out since the reader was last here, in a list from newest to oldest: `last` is the oldest of them, where the line goes. */
export type NewSinceVisit = { last: string; words: string };

/**
 * `null` for a first visit, for nothing new, for a list in another order, and when all of it is new: there is nothing to tell apart then.
 * `ahead` are the posts pinned above the list, which count too.
 */
export function useNewSinceVisit(posts: PostItem[], sort: Sort, ahead: PostItem[] = []): NewSinceVisit | null {
  const visit = useLastVisit();
  if (visit === null || sort !== "newest") return null;
  const isNew = (post: PostItem) => Boolean(post.published) && Date.parse(post.published ?? "") > visit.since;
  const last = posts.findLast(isNew);
  return last && !posts.every(isNew) ? { last: last.slug, words: `${[...ahead, ...posts].filter(isNew).length} new ${sinceVisit(visit)}` } : null;
}

/** The thin line that marks where the reader left off. */
export function VisitLine({ words }: { words: string }) {
  return <div className="wri-visit">{words}</div>;
}
