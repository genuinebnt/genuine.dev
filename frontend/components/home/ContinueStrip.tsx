"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { postPath } from "../../lib/cmsPages";
import { continueItems, minutesLeft, READ_PERCENT } from "../../lib/home";
import { clearReadHistory, useReadHistory } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";

export type ContinuePost = { slug: string; title: string; readingMin: number; color: string };

const SHOWN = 2;

/** "Pick up where you left off": local reading state, never sent anywhere. Hidden until there is some. */
export function ContinueStrip({ posts, series }: { posts: ContinuePost[]; series: SeriesRecord[] }) {
  const history = useReadHistory();
  const bySlug = new Map(posts.map((p) => [p.slug, p]));
  const percentOf = (slug: string) => history[slug]?.percent ?? null;
  // Derived from the hook's snapshot, not read from storage here, so the server render and
  // the first client render agree (both empty) and the strip appears after hydration.
  const started = Object.entries(history)
    .filter(([slug, p]) => bySlug.has(slug) && p.percent < READ_PERCENT)
    .sort(([, a], [, b]) => b.updatedAt.localeCompare(a.updatedAt))
    .map(([slug, p]) => ({ slug, percent: p.percent }));
  const items = continueItems(started, series, percentOf, SHOWN);
  if (items.length === 0) return null;

  return (
    <section id="continue" className="hm-cont" style={{ paddingTop: 20 }}>
      <div className="k-tbar">
        <span className="ly-lab" style={{ flex: "none" }}>
          Pick up where you left off
        </span>
        {items.map((item) => {
          const post = bySlug.get(item.slug);
          if (!post) return null;
          const isPost = item.kind === "post";
          const style = {
            "--c": isPost ? post.color : "var(--vio)",
            "--w": `${isPost ? item.percent : Math.round(((item.part - 1) / item.total) * 100)}%`,
          } as CSSProperties;
          return (
            <Link key={item.slug} className="ly-it" href={postPath(item.slug)} style={style}>
              <div className="ly-itt">
                <h5>{isPost ? post.title : `Next in ${item.seriesName}: ${post.title}`}</h5>
                <span>
                  {isPost
                    ? `${Math.round(item.percent)}% · ${minutesLeft(post.readingMin, item.percent)} min left`
                    : `part ${item.part} of ${item.total}`}
                </span>
              </div>
              <span className="ly-itb" />
            </Link>
          );
        })}
        <button className="k-btn ghost xs" type="button" onClick={clearReadHistory}>
          Clear history
        </button>
      </div>
    </section>
  );
}
