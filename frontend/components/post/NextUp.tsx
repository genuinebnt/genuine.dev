import Link from "next/link";
import type { CSSProperties } from "react";
import type { PostDetail, PostItem } from "../../lib/api";
import { postPath } from "../../lib/cmsPages";
import { displayTitle } from "../../lib/displayTitle";
import type { SeriesRecord } from "../../lib/series";
import { deriveTopic, topicColor } from "../../lib/topic";
import { PostCover } from "../cover/PostCover";
import { FinishedPartStrip } from "../series/PartStrip";

/**
 * Where to go after the last line: the series overview and the next part, or the neighbouring posts. A phone gets the
 * next part as one card with its cover and the series' strip, under the thumb, and the rest as quiet links above it.
 */
export function NextUp({ doc, posts, series }: { doc: PostDetail; posts: PostItem[]; series: SeriesRecord | null }) {
  if (series) {
    const position = series.parts.findIndex((p) => p.slug === doc.slug) + 1;
    const previous = series.parts[position - 2] ?? null;
    const next = series.parts[position] ?? null;
    const nextPost = next && posts.find((post) => post.slug === next.slug);
    return (
      <nav id="up-next" className="k-pnav upn post-pnav" aria-label="Series">
        {previous && (
          <Link className="upn-pv" href={postPath(previous.slug)} aria-label={`Previous: part ${previous.part}, ${previous.title}`}>
            ← Part {previous.part}
          </Link>
        )}
        <Link className="upn-ov" href={`/series/${series.slug}`}>
          <small>↑ Series overview</small>
          <b>{series.name}</b>
        </Link>
        {next && (
          <Link className="upn-nx" href={postPath(next.slug)} data-vt-series={series.name}>
            <small>
              Up next · Part {next.part} of {series.parts.length} · {next.reading_min} min →
            </small>
            <b data-vt-title>{displayTitle(next.title)}</b>
            {nextPost && (
              <span className="cv" aria-hidden="true" style={{ "--c": topicColor(deriveTopic(nextPost.metadata)) } as CSSProperties}>
                <PostCover metadata={nextPost.metadata} />
              </span>
            )}
            <FinishedPartStrip slug={doc.slug} current={position} total={series.parts.length} />
          </Link>
        )}
      </nav>
    );
  }
  if (!doc.prev && !doc.next) return null;
  return (
    <nav className="k-pnav post-pnav" aria-label="More posts">
      {doc.prev ? (
        <Link href={postPath(doc.prev.slug)}>
          <small>← Previous</small>
          <b data-vt-title>{displayTitle(doc.prev.title)}</b>
        </Link>
      ) : (
        <span />
      )}
      {doc.next && (
        <Link href={postPath(doc.next.slug)}>
          <small>Next →</small>
          <b data-vt-title>{displayTitle(doc.next.title)}</b>
        </Link>
      )}
    </nav>
  );
}
