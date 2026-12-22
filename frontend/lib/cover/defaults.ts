/**
 * Gives every post without a chosen cover a drawing of its own, picked from what the post is about.
 *
 * It reads the catalogue, so call it where the posts are fetched (server pages, admin screens), never
 * in a reader-facing client component.
 */
import type { PostItem } from "../api";
import { deriveTopic, type Topic } from "../topic";
import { parseCover } from "./schema";
import { contextFromPost, suggestCovers } from "./suggest";

type TopicHint = Pick<Topic, "key" | "cover">;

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
    // One more option than there are drawings in use, so at least one of them is free.
    const options = suggestCovers(context, taken.size + 1);
    const { spec } = options.find((option) => !taken.has(option.spec.motif)) ?? options[0];
    taken.add(spec.motif);
    picked.set(post.slug, { ...post, metadata: { ...post.metadata, cover: spec } });
  }
  return posts.map((post) => picked.get(post.slug) ?? post);
}

const oldestFirst = (a: PostItem, b: PostItem) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.slug.localeCompare(b.slug);
