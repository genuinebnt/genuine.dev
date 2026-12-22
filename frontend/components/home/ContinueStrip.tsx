"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { postPath } from "../../lib/cmsPages";
import { continueItems, minutesLeft } from "../../lib/homeProgress";
import { clearReadHistory, unfinished, useReadHistory } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";

export type ContinuePost = { slug: string; title: string; readingMin: number; color: string };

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
            const isPost = item.kind === "post";
            const style = {
              "--c": isPost ? post.color : "var(--vio)",
              "--w": `${isPost ? item.percent : Math.round(((item.part - 1) / item.total) * 100)}%`,
            } as CSSProperties;
            return (
              <Link key={item.slug} className="ci" href={postPath(item.slug)} style={style}>
                <span className="kind">
                  <i aria-hidden="true" />
                  {isPost ? "Continue" : `Next in ${item.seriesName}`}
                </span>
                <h5>{post.title}</h5>
                <span className="foot">
                  <span>
                    {isPost
                      ? `${Math.round(item.percent)}% read · ${minutesLeft(post.readingMin, item.percent)} min left`
                      : `Part ${item.part} of ${item.total} · ${post.readingMin} min`}
                  </span>
                  <b>{isPost ? "Resume" : "Start"} →</b>
                </span>
                <span className="bar" />
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
