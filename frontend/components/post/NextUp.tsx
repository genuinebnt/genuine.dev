import Link from "next/link";
import type { PostDetail } from "../../lib/api";
import { postPath } from "../../lib/cmsPages";
import { displayTitle } from "../../lib/displayTitle";
import type { SeriesRecord } from "../../lib/series";

/** Where to go after the last line: the series overview and the next part, or the neighbouring posts. A phone has `ReadNext` instead. */
export function NextUp({ doc, series }: { doc: PostDetail; series: SeriesRecord | null }) {
  if (series) {
    const position = series.parts.findIndex((p) => p.slug === doc.slug) + 1;
    const next = series.parts[position] ?? null;
    return (
      <nav className="k-pnav post-pnav" aria-label="Series">
        <Link href={`/series/${series.slug}`}>
          <small>↑ Series overview</small>
          <b>{series.name}</b>
        </Link>
        {next && (
          <Link href={postPath(next.slug)} data-vt-series={series.name}>
            <small>
              Up next · Part {next.part} of {series.parts.length} · {next.reading_min} min →
            </small>
            <b data-vt-title>{displayTitle(next.title)}</b>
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
