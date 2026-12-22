"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { postPath } from "../../lib/cmsPages";
import { minutesLeft, type ContinueItem } from "../../lib/homeProgress";
import { READ_PERCENT } from "../../lib/readHistory";
import type { SeriesPart, SeriesRecord } from "../../lib/series";
import { PostCover } from "../cover/PostCover";
import NumberReels from "../ui/NumberReels";
import type { ContinuePost } from "./ContinueStrip";

/** One place to resume: how far in, the post, its series part by part, and its cover. */
export function ContinueCard({
  item,
  post,
  series,
  percentOf,
}: {
  item: ContinueItem;
  post: ContinuePost;
  series: SeriesRecord | null;
  percentOf: (slug: string) => number | null;
}) {
  const [peek, setPeek] = useState<SeriesPart | null>(null);
  const isPost = item.kind === "post";
  const target = isPost ? Math.round(item.percent) : item.part;
  // The reels mount at zero and roll to the reader's place.
  const [shown, setShown] = useState(0);
  useEffect(() => setShown(target), [target]);

  const peeked = peek && peek.slug !== item.slug ? peek : null;
  const peekedPercent = peeked ? Math.round(percentOf(peeked.slug) ?? 0) : 0;
  const kind = series ? (isPost ? `Reading · ${series.name}` : `Next in ${series.name}`) : "Continue";

  return (
    <div className="cr" style={{ "--c": series ? "var(--vio)" : post.color } as CSSProperties}>
      <div className="cr-card">
        <div className="cr-no">
          <b aria-hidden="true">
            <NumberReels value={shown} digits={isPost ? 1 : 2} />
            {isPost && <em>%</em>}
          </b>
          <small>{isPost ? "read" : `of ${item.total}`}</small>
        </div>
        <div className="cr-body">
          <span className="kind">{peeked ? `Part ${peeked.part} of ${series?.parts.length}` : kind}</span>
          <h5>
            <Link className="cr-title" href={postPath(item.slug)}>
              {peeked ? peeked.title : post.title}
            </Link>
          </h5>
          {series ? (
            <ol className="cr-track" onPointerLeave={() => setPeek(null)}>
              {series.parts.map((part) => {
                const percent = percentOf(part.slug) ?? 0;
                const filled = percent >= READ_PERCENT ? 100 : percent;
                return (
                  <li key={part.slug}>
                    <Link
                      className="cr-stop"
                      href={postPath(part.slug)}
                      aria-label={`Part ${part.part}: ${part.title}${filled === 100 ? ", read" : ""}`}
                      data-next={part.slug === item.slug || undefined}
                      style={{ "--f": `${filled}%` } as CSSProperties}
                      onPointerEnter={() => setPeek(part)}
                      onFocus={() => setPeek(part)}
                      onBlur={() => setPeek(null)}
                    />
                  </li>
                );
              })}
              {series.planned_parts.map((title) => (
                <li key={title} aria-hidden="true" title={`Planned: ${title}`}>
                  <span className="cr-stop planned" />
                </li>
              ))}
            </ol>
          ) : (
            <span className="cr-track" aria-hidden="true">
              <span className="cr-stop" style={{ flex: 1, "--f": `${target}%` } as CSSProperties} />
            </span>
          )}
          <span className="foot">
            <span>
              {peeked
                ? `${peeked.reading_min} min · ${peekedPercent >= READ_PERCENT ? "read" : peekedPercent > 0 ? `${peekedPercent}% read` : "not read"}`
                : isPost
                  ? `${minutesLeft(post.readingMin, item.percent)} min left`
                  : `Part ${item.part} · ${post.readingMin} min`}
            </span>
            <b>{peeked ? "Open" : isPost ? "Resume" : "Start"} →</b>
          </span>
        </div>
        <span className="cr-cv" aria-hidden="true">
          <PostCover metadata={post.metadata} topicCover={post.cover} />
        </span>
      </div>
    </div>
  );
}
