import type { PostDetail, PostItem } from "./api";
import { postPath } from "./cmsPages";
import { displayTitle } from "./displayTitle";
import type { SeriesRecord } from "./series";
import { deriveTopic, topicColor } from "./topic";
import type { NextRead } from "../components/reader/ReadNext";

/** The one article a phone offers after this one: the next part of its series, else the closest related post, else its neighbour in time. */
export function nextRead(doc: PostDetail, posts: PostItem[], series: SeriesRecord | null, related: PostItem | null): NextRead | null {
  const part = series?.parts[series.parts.findIndex((candidate) => candidate.slug === doc.slug) + 1];
  const slug = part?.slug ?? related?.slug ?? doc.next?.slug ?? doc.prev?.slug;
  const post = posts.find((candidate) => candidate.slug === slug);
  if (!post) return null;
  const topic = deriveTopic(post.metadata);
  return {
    href: postPath(post.slug),
    title: displayTitle(post.title),
    kicker: part ? `Next, part ${part.part} of ${series?.parts.length}` : "Keep reading",
    detail: `${topic}, ${post.reading_min} min`,
    color: topicColor(topic),
    metadata: post.metadata,
  };
}
