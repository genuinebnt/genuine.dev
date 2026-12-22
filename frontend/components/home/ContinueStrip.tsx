"use client";

import { continueItems } from "../../lib/homeProgress";
import { clearReadHistory, unfinished, useReadHistory } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";
import type { Topic } from "../../lib/topic";
import { ContinueCard } from "./ContinueCard";

export type ContinuePost = {
  slug: string;
  title: string;
  readingMin: number;
  color: string;
  cover: Topic["cover"];
  metadata?: Record<string, unknown>;
};

const SHOWN = 3;

/** "Pick up where you left off": local reading state, never sent anywhere. Hidden until there is some. */
export function ContinueStrip({ posts, series }: { posts: ContinuePost[]; series: SeriesRecord[] }) {
  const history = useReadHistory();
  const bySlug = new Map(posts.map((p) => [p.slug, p]));
  const percentOf = (slug: string) => history[slug]?.percent ?? null;
  // Derived from the hook's snapshot, not read from storage here, so the server render and
  // the first client render agree (both empty) and the strip appears after hydration.
  const started = unfinished(history).filter((s) => bySlug.has(s.slug));
  const items = continueItems(started, series, percentOf, SHOWN);
  if (items.length === 0) return null;

  return (
    <section id="continue" className="hm-cont" aria-label="Pick up where you left off">
      <div className="k-tbar">
        <div className="hd">
          <span className="ly-lab">Pick up where you left off</span>
          <button className="k-btn ghost xs" type="button" onClick={clearReadHistory}>
            Clear history
          </button>
        </div>
        <div className="cards">
          {items.map((item) => {
            const post = bySlug.get(item.slug);
            if (!post) return null;
            const inSeries = series.find((record) => record.parts.some((part) => part.slug === item.slug));
            return <ContinueCard key={item.slug} item={item} post={post} series={inSeries ?? null} percentOf={percentOf} />;
          })}
        </div>
      </div>
    </section>
  );
}
