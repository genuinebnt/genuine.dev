import Link from "next/link";
import type { CSSProperties } from "react";
import type { PostItem } from "../../lib/api";
import { splitTagline } from "../../lib/footer";
import { postsInYear, writingSinceLine } from "../../lib/home";
import type { SeriesRecord } from "../../lib/series";
import { ReadTile } from "./ReadTile";
import RollIn from "../ui/RollIn";

/** One line of who, the tagline with its last word lit, and the three count tiles. */
export function HomeIntro({
  tagline,
  leadHtml,
  posts,
  series,
  now,
}: {
  tagline: string;
  leadHtml: string | null;
  posts: PostItem[];
  series: SeriesRecord[];
  now: Date;
}) {
  const since = writingSinceLine(posts, now);
  const { lead, last } = splitTagline(tagline);
  const thisYear = postsInYear(posts, now.getUTCFullYear()).length;
  const inProgress = series.filter((s) => s.status === "in_progress").length;

  return (
    <section className="hm-intro">
      <div>
        {since && (
          <div className="k-eyebrow k-rv" style={{ "--i": 0, "--c": "var(--grn)" } as CSSProperties}>
            <span className="dot k-ping" />
            {since}
          </div>
        )}
        <h1 className="k-h1 md k-rv" style={{ "--i": 1 } as CSSProperties}>
          {lead}
          <em className="rgb">{last}</em>
        </h1>
        {leadHtml && (
          <div className="k-lead k-rv" style={{ "--i": 2 } as CSSProperties} dangerouslySetInnerHTML={{ __html: leadHtml }} />
        )}
      </div>
      <div className="ly-tiles k-rv" style={{ "--i": 3 } as CSSProperties}>
        <Link className="ly-tl" href="/writing">
          <em>Posts</em>
          <strong><RollIn value={posts.length} /></strong>
          <small>{thisYear} this year</small>
        </Link>
        <Link className="ly-tl" href="/series">
          <em>Series</em>
          <strong><RollIn value={series.length} /></strong>
          <small>{inProgress} in progress</small>
        </Link>
        <ReadTile slugs={posts.map((p) => p.slug)} />
      </div>
    </section>
  );
}
