import Link from "next/link";
import type { PostNavItem, SeriesPlacement } from "../lib/api";
import { postPath } from "../lib/cmsPages";

export function SeriesBanner({
  series,
  prev,
  next,
}: {
  series: SeriesPlacement;
  prev?: PostNavItem | null;
  next?: PostNavItem | null;
}) {
  if (!series) return null;

  return (
    <div className="series-banner">
      <div className="series-banner-main">
        <span className="series-banner-label">Series</span>
        <span>
          Part {series.part} of{" "}
          <Link href={`/series/${series.slug}`} className="series-banner-name">
            {series.name}
          </Link>
        </span>
      </div>
      {(prev || next) && (
        <div className="series-banner-nav">
          {prev ? (
            <Link href={postPath(prev.slug)} className="series-banner-link">
              ← {prev.title}
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={postPath(next.slug)} className="series-banner-link series-banner-link-next">
              {next.title} →
            </Link>
          ) : null}
        </div>
      )}
    </div>
  );
}
