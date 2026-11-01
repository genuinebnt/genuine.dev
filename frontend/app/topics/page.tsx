import { redirect } from "next/navigation";
import { getPosts } from "../../lib/api";
import { fetchTopics } from "../../lib/topic";
import { buildTopicRail, tagQuery, topicForTag } from "../../lib/topicPage";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ tag?: string | string[] }>;

/**
 * The way into topics, with no page of its own: the board opens on a topic with the
 * rail beside it, so this sends readers to the biggest one. An old `/tags/{tag}` link
 * arrives here as `?tag=` and lands on the topic with the most posts carrying it, with
 * that tag selected.
 */
export default async function TopicsEntry({ searchParams }: { searchParams: SearchParams }) {
  const { tag } = await searchParams;
  const requested = (Array.isArray(tag) ? tag[0] : tag)?.toLowerCase();
  const [posts, topics] = await Promise.all([getPosts(), fetchTopics()]);
  const rail = buildTopicRail(posts, topics);
  const tagged = requested ? topicForTag(rail, posts, requested) : null;
  if (tagged && requested) redirect(`/topics/${tagged}${tagQuery([requested])}`);
  if (rail.length === 0) redirect("/writing");
  redirect(`/topics/${rail[0].key}`);
}
