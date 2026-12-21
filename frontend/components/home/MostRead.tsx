import Link from "next/link";
import type { CSSProperties } from "react";
import type { PostItem } from "../../lib/api";
import { compactCount, monthName } from "../../lib/home";
import { glyphCaption, postGlyph } from "../../lib/metadata";
import type { PopularPost } from "../../lib/popular";
import { PostCover } from "../cover/PostCover";
import RankNumber from "../ui/RankNumber";
import { SectionHead } from "./SectionHead";
import { lookOf, type TopicLooks } from "./topics";

/**
 * Home's "Most read": ranked from real visits, left out until there are any. The first post is a
 * cover card; in a narrow cell (a phone, a rail) the rest are rows with a small cover (Refresh boards 1 and 2, option B).
 */
export function MostRead({
  popular,
  posts,
  looks,
  postCount,
  now,
}: {
  popular: PopularPost[];
  posts: PostItem[];
  looks: TopicLooks;
  postCount: number;
  now: Date;
}) {
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  const ranked = popular.flatMap((item) => {
    const post = bySlug.get(item.slug);
    return post ? [{ item, post }] : [];
  });
  if (ranked.length === 0) return null;

  return (
    <section className="hm-sec hm-mostread">
      <SectionHead title={`Most read · ${monthName(now)}`} href="/writing" link={`All ${postCount} posts →`} />
      <div className="feat-grid hm-mr-list k-stag">
        {ranked.map(({ item, post }, index) => {
          const look = lookOf(post, looks);
          return (
            <div
              key={item.slug}
              className="k-cell"
              style={{ "--c": look.color, "--i": index, "--w": `${Math.round(item.share * 100)}%` } as CSSProperties}
            >
              <Link className="hm-mr k-lift" href={item.href}>
                <span className="art" aria-hidden="true">
                  <PostCover metadata={post.metadata} topicCover={look.cover} caption={glyphCaption(postGlyph(post.metadata))} />
                </span>
                <RankNumber rank={item.rank} color={look.color} large />
                <span className="m">
                  <span className="k-tp">{look.label}</span>
                  <span className="min">{post.reading_min} min</span>
                  <span>{compactCount(item.views)} reads</span>
                </span>
                <h3>{post.title}</h3>
                <span className="bar" />
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}
