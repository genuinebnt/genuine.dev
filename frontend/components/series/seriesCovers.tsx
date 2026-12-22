import type { ReactNode } from "react";
import type { PostItem } from "../../lib/api";
import { glyphCaption, postGlyph } from "../../lib/metadata";
import type { SeriesRecord } from "../../lib/series";
import { PostCover } from "../cover/PostCover";

/** Each series' cover is its first part's: a series reads as one subject. `posts` must already have their default covers. */
export function seriesCovers(series: SeriesRecord[], posts: PostItem[]): Record<string, ReactNode> {
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  return Object.fromEntries(
    series.flatMap((s) => {
      const first = s.parts[0] && bySlug.get(s.parts[0].slug);
      if (!first) return [];
      return [[s.slug, <PostCover key={s.slug} metadata={first.metadata} caption={glyphCaption(postGlyph(first.metadata))} />]];
    }),
  );
}
