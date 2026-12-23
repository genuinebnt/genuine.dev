import Link from "next/link";
import type { CSSProperties } from "react";
import { displayTitle } from "../../lib/displayTitle";
import type { PostItem } from "../../lib/api";
import { monthName } from "../../lib/home";
import { glyphCaption, postGlyph } from "../../lib/metadata";
import type { PopularPost } from "../../lib/popular";
import { PostCover } from "../cover/PostCover";
import FillBar from "../ui/FillBar";
import { lookOf, type TopicLooks } from "./topics";

/**
 * Home's "Most read this month" (Refresh board 41, C's cards in A's layout): ranked from real visits and left out
 * until there are any. The top post is the large card; the next two sit beside it, each with its rank outlined over
 * its cover. A narrow cell (a phone) stacks them with a smaller cover.
 */
export function MostReadMonth({ popular, posts, looks, postCount, now }: { popular: PopularPost[]; posts: PostItem[]; looks: TopicLooks; postCount: number; now: Date }) {
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  const ranked = popular.flatMap((item) => {
    const post = bySlug.get(item.slug);
    return post ? [{ item, post, look: lookOf(post, looks) }] : [];
  });
  if (ranked.length === 0) return null;
  const [lead, ...rest] = ranked;

  const cover = (entry: (typeof ranked)[number]) => (
    <PostCover metadata={entry.post.metadata} caption={glyphCaption(postGlyph(entry.post.metadata))} />
  );
  const meta = (entry: (typeof ranked)[number]) => (
    <div className="m">
      <span className="k-tp">{entry.look.label}</span>
      <span>{entry.post.reading_min} min</span>
      <span>
        <b>{entry.item.views}</b> reads
      </span>
    </div>
  );
  const style = (entry: (typeof ranked)[number], index: number) =>
    ({ "--c": entry.look.color, "--i": index }) as CSSProperties;

  return (
    <section className="k-sec wide hm-mr">
      <div className="k-sech">
        <span className="t">Most read · {monthName(now)}</span>
        <span className="rule" />
        <Link className="c" href="/writing">
          All {postCount} posts →
        </Link>
      </div>
      <div className={rest.length > 0 ? "hm-mr-g k-stag" : "hm-mr-g solo k-stag"}>
        <Link className="hm-mr-lead k-lift" href={lead.item.href} style={style(lead, 0)}>
          <span className="top">
            <span className="cv" aria-hidden="true">
              {cover(lead)}
            </span>
            <span className="rib">Most read</span>
            <b aria-label={`Number ${lead.item.rank}`}>{lead.item.rank}</b>
          </span>
          <span className="bd">
            {meta(lead)}
            <h3>{displayTitle(lead.post.title)}</h3>
            {lead.post.summary && <p>{lead.post.summary}</p>}
            <FillBar fraction={lead.item.share} />
          </span>
        </Link>
        {rest.length > 0 && (
          <div className="hm-mr-side">
            {rest.map((entry, index) => (
              <Link key={entry.item.slug} className="hm-mr-row k-lift" href={entry.item.href} style={style(entry, index + 1)}>
                <span className="top">
                  <span className="cv" aria-hidden="true">
                    {cover(entry)}
                  </span>
                  <b aria-label={`Number ${entry.item.rank}`}>{entry.item.rank}</b>
                </span>
                <span className="bd">
                  <h4>{displayTitle(entry.post.title)}</h4>
                  {meta(entry)}
                  <FillBar fraction={entry.item.share} />
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
