/**
 * Gives every post without a chosen cover a drawing of its own, picked from what the post is about.
 *
 * It reads the catalogue, so call it where the posts are fetched (server pages, admin screens), never
 * in a reader-facing client component.
 */
import type { PostItem } from "../api";
import { deriveTopic, type Topic } from "../topic";
import { parseCover } from "./schema";
import type { CoverSpec } from "./spec";
import { contextFromPost, suggestCovers, type CoverContext } from "./suggest";

type TopicHint = Pick<Topic, "key" | "cover">;

/** Enough for every post of the site; the one read longest ago goes first. */
const KEPT = 300;
const ranked = new Map<string, CoverSpec[]>();

/**
 * Every drawing for a post, best match first. Kept, because the answer changes only when the post's words do, and reading the whole
 * catalogue against every post was half of what the server did for each page that lists posts.
 */
function drawingsFor(context: CoverContext): CoverSpec[] {
  const key = JSON.stringify(context);
  const specs = ranked.get(key) ?? suggestCovers(context, Infinity).map(({ spec }) => spec);
  ranked.delete(key);
  ranked.set(key, specs);
  if (ranked.size > KEPT) ranked.delete(ranked.keys().next().value as string);
  return specs;
}

/**
 * `posts` in the order given, each with `metadata.cover` set. No two share a drawing while the
 * catalogue has one to spare. Picks are made oldest first (drafts, which have no date, last), so
 * publishing a new post leaves the older ones' covers as they were.
 */
export function withDefaultCovers(posts: PostItem[], topics: TopicHint[]): PostItem[] {
  const taken = new Set(posts.flatMap((post) => parseCover(post.metadata?.cover)?.motif ?? []));
  const picked = new Map<string, PostItem>();
  const unchosen = posts.filter((post) => !parseCover(post.metadata?.cover));
  for (const post of unchosen.sort(oldestFirst)) {
    const key = deriveTopic(post.metadata);
    const context = contextFromPost(post, { key, cover: topics.find((topic) => topic.key === key)?.cover });
    const drawings = drawingsFor(context);
    const spec = drawings.find(({ motif }) => !taken.has(motif)) ?? drawings[0];
    taken.add(spec.motif);
    picked.set(post.slug, { ...post, metadata: { ...post.metadata, cover: spec } });
  }
  return posts.map((post) => picked.get(post.slug) ?? post);
}

const oldestFirst = (a: PostItem, b: PostItem) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.slug.localeCompare(b.slug);
