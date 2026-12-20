"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { postPath } from "../../lib/cmsPages";
import { compactCount } from "../../lib/home";
import { continueItems, minutesLeft } from "../../lib/homeProgress";
import { unfinished, useReadHistory } from "../../lib/readHistory";
import type { PopularPost } from "../../lib/popular";
import type { SeriesRecord } from "../../lib/series";
import type { ContinuePost } from "./ContinueStrip";

const RANKED = 3;

/**
 * The third column Home gains on a wide screen (Refresh board 18): where the reader left off, the
 * most read posts and the series, as short lists beside the featured row. Below that width the
 * same three are the full-width strip and sections further down.
 */
export function HomeRail({ posts, series, popular }: { posts: ContinuePost[]; series: SeriesRecord[]; popular: PopularPost[] }) {
  const history = useReadHistory();
  const bySlug = new Map(posts.map((p) => [p.slug, p]));
  const percentOf = (slug: string) => history[slug]?.percent ?? null;
  const started = unfinished(history).filter((s) => bySlug.has(s.slug));
  const resume = continueItems(started, series, percentOf, 1)[0];
  const resumePost = resume ? bySlug.get(resume.slug) : undefined;
  const ranked = popular.flatMap((item) => (bySlug.has(item.slug) ? [item] : [])).slice(0, RANKED);

  return (
    <aside className="hm-rail" aria-label="Pick up, most read and series">
      {resume && resumePost && (
        <div className="hm-box">
          <div className="h">
            Continue reading
            {resume.kind === "post" && <span>{Math.round(resume.percent)}%</span>}
          </div>
          <Link className="row" href={postPath(resume.slug)}>
            <i>→</i>
            <span>{resumePost.title}</span>
            <small>{resume.kind === "post" ? `${minutesLeft(resumePost.readingMin, resume.percent)} min` : `part ${resume.part}`}</small>
          </Link>
          {resume.kind === "post" && (
            <span className="bar" style={{ "--w": `${resume.percent}%` } as CSSProperties} />
          )}
        </div>
      )}
      {ranked.length > 0 && (
        <div className="hm-box">
          <div className="h">Most read · 30 days</div>
          {ranked.map((item) => (
            <Link key={item.slug} className="row" href={item.href}>
              <i>{item.rank}</i>
              <span>{item.title}</span>
              <small>{compactCount(item.views)}</small>
            </Link>
          ))}
        </div>
      )}
      {series.length > 0 && (
        <div className="hm-box">
          <div className="h">
            Series<span>{series.length}</span>
          </div>
          {series.slice(0, RANKED).map((s) => (
            <Link key={s.slug} className="row" href={`/series/${s.slug}`}>
              <i style={{ color: s.status === "complete" ? "var(--grn)" : "var(--vio)" }}>◆</i>
              <span>{s.name}</span>
              <small>
                {s.parts.length}/{s.parts.length + s.planned_parts.length}
              </small>
            </Link>
          ))}
        </div>
      )}
    </aside>
  );
}
