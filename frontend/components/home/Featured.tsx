import Link from "next/link";
import { displayTitle } from "../../lib/displayTitle";
import type { PostItem } from "../../lib/api";
import { postPath } from "../../lib/cmsPages";
import { plural, shortDate, type LeadStats } from "../../lib/home";
import { postGlyph } from "../../lib/metadata";
import type { SeriesRecord } from "../../lib/series";
import { PostCover } from "../cover/PostCover";
import { lookOf, topicStyle, type TopicLooks } from "./topics";

/** The lead art's code lines take the board's chip colours in turn: violet, green, red. */
const CHIP_TONES = ["v", "g", "b"];

/** The lead's series and its part number, from the post's own placement. */
function placementOf(post: PostItem, series: SeriesRecord[]) {
  const record = post.series && series.find((s) => s.slug === post.series?.slug);
  return record && post.series ? { series: record, part: post.series.part } : null;
}

/** The owner's picks: one lead story and the next three. */
export function Featured({
  lead,
  side,
  series,
  looks,
  stats,
}: {
  lead: PostItem;
  side: PostItem[];
  series: SeriesRecord[];
  looks: TopicLooks;
  stats: LeadStats | null;
}) {
  const look = lookOf(lead, looks);
  const glyph = postGlyph(lead.metadata);
  const placement = placementOf(lead, series);
  const partLine = placement && `${placement.series.name} · part ${placement.part} of ${placement.series.parts.length}`;

  return (
    <section id="featured" className="hm-hero">
      <article className="ft-lead k-lift" style={topicStyle(look.color)}>
        <div className="ft-meta">
          <span className="k-pill solid">FEATURED</span>
          <span className="k-tp">{look.label}</span>
          {partLine && (
            <span className="k-pill c" style={topicStyle("var(--vio)")}>
              {partLine}
            </span>
          )}
          <span className="k-cap" style={{ marginLeft: "auto" }}>
            {lead.reading_min} min · {shortDate(lead.date)}
          </span>
        </div>
        <div className="ft-art">
          <span className="ft-dia">
            <PostCover metadata={lead.metadata} />
          </span>
          {glyph?.split("\n").map((line, i) => (
            <code key={i} className={`ft-chip ${CHIP_TONES[i % CHIP_TONES.length]}`}>
              {line}
            </code>
          ))}
        </div>
        <div>
          <h2>
            <Link className="ft-title" href={postPath(lead.slug)} data-vt-series={lead.series?.name}>
              {displayTitle(lead.title)}
            </Link>
          </h2>
          {lead.summary && <p className="dek">{lead.summary}</p>}
          <span className="k-cap ft-mcap">
            {lead.reading_min} min{placement && ` · part ${placement.part} of ${placement.series.parts.length}`}
          </span>
          <div className="ft-acts">
            <Link className="k-btn go" href={postPath(lead.slug)} tabIndex={-1}>
              Read the post<span className="kb">↵</span>
            </Link>
            {placement && (
              <Link className="k-btn" href={postPath(placement.series.parts[0].slug)}>
                Start the series
              </Link>
            )}
            {stats && (
              <span className="k-cap" style={{ marginLeft: "auto" }}>
                ♥ {stats.likes}
                {stats.comments !== null && ` · ${plural(stats.comments, "comment")}`}
              </span>
            )}
          </div>
        </div>
      </article>
      {side.length > 0 && (
        <div className="ft-side k-stag">
          {side.map((post, i) => {
            const sideLook = lookOf(post, looks);
            return (
              <Link key={post.slug} className="ft-mini k-lift" href={postPath(post.slug)} data-vt-series={post.series?.name} style={topicStyle(sideLook.color, i)}>
                <span className="ft-num">{String(i + 2).padStart(2, "0")}</span>
                <div>
                  <div className="ft-top">
                    <span className="k-tp">{sideLook.label}</span>
                    <span className="k-cap">{post.reading_min} min</span>
                  </div>
                  <h3>{displayTitle(post.title)}</h3>
                  {post.summary && <p>{post.summary}</p>}
                </div>
                <span className="ft-cv" aria-hidden="true">
                  <PostCover metadata={post.metadata} />
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
