"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CSSProperties } from "react";
import type { PostItem } from "../lib/api";
import { deriveTopic, topicColor } from "../lib/topic";
import { docBreadcrumb } from "../lib/breadcrumb";
import { postSeries } from "../lib/metadata";
import { seriesSlug } from "../lib/series";
import { postPath } from "../lib/cmsPages";

/** Tags rendered inline per card; the rest collapse into a "+N" chip — same
 *  limit `ArticleTable` uses for its row so grid/list don't disagree. */
const CARD_TAG_LIMIT = 4;

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "";
  try {
    return new Date(dateStr).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
}

function isNew(dateStr: string | null): boolean {
  if (!dateStr) return false;
  try {
    return Date.now() - new Date(dateStr).getTime() < 14 * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

/** Grid-mode counterpart to `ArticleTable`'s row — same `.feat-card` shell the
 *  homepage's featured-writing grid already uses, extended with the bits a
 *  list row has that the homepage card doesn't need (new/series badges, a
 *  tag row). A `div` + click handler rather than a real `<Link>` so the
 *  nested series-pill link can stop propagation, same pattern every list row
 *  in this codebase already uses for the same reason. */
export function ArticleGridCard({ post, seriesTotal }: { post: PostItem; seriesTotal?: number }) {
  const router = useRouter();
  const metadata = post.metadata as Record<string, unknown> | undefined;
  const topic = deriveTopic(metadata);
  const color = topicColor(topic);
  const tags = (metadata?.tags as string[] | undefined) ?? [];
  const series = postSeries(metadata);
  const href = postPath(post.slug);

  return (
    <div
      className="feat-card"
      style={{ "--item-acc": color } as CSSProperties}
      onClick={() => router.push(href)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          router.push(href);
        }
      }}
      role="link"
      tabIndex={0}
      aria-label={`Read ${post.title}`}
    >
      <div className="fc-body">
        <div className="fc-toprow">
          <span className="fc-dot" style={{ background: color }} aria-hidden />
          <span className="fc-tag" style={{ color }}>
            {topic || tags[0] || "post"}
          </span>
          {isNew(post.date) && <span className="new-badge">new</span>}
          {series && (
            <Link
              href={`/series/${seriesSlug(series.name)}`}
              className="series-pill"
              title={series.name}
              onClick={(e) => e.stopPropagation()}
            >
              Part {series.part}
              {seriesTotal ? `/${seriesTotal}` : ""}
            </Link>
          )}
        </div>
        <div className="fc-path">{docBreadcrumb("articles", post.slug, topic)}</div>
        <div className="fc-title">{post.title}</div>
        {post.summary && <div className="fc-summary">{post.summary}</div>}
        {tags.length > 0 && (
          <div className="pt-tags fc-chips">
            {tags.slice(0, CARD_TAG_LIMIT).map((t) => (
              <span key={t} className="pt-tag">
                {t}
              </span>
            ))}
            {tags.length > CARD_TAG_LIMIT && (
              <span className="pt-tag pt-tag-more" title={tags.slice(CARD_TAG_LIMIT).join(", ")}>
                +{tags.length - CARD_TAG_LIMIT}
              </span>
            )}
          </div>
        )}
        <div className="fc-meta">
          <span>{formatDate(post.date)}</span>
          <span>{post.reading_min} min</span>
        </div>
      </div>
    </div>
  );
}
