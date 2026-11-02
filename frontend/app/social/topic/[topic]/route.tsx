import { SITE_URL } from "../../../../lib/site";
import { sectionCardModel } from "../../../../lib/socialCard";
import { renderCard } from "../../../../lib/socialImage";
import { getPosts } from "../../../../lib/api";
import { postsInTopic } from "../../../../lib/topicPage";
import { fetchTopics } from "../../../../lib/topic";

/** A topic's share image: its label in the topic's own colour. */
export async function GET(request: Request, { params }: { params: Promise<{ topic: string }> }) {
  const { topic: raw } = await params;
  const key = decodeURIComponent(raw).toLowerCase();
  const [topics, posts] = await Promise.all([fetchTopics(), getPosts()]);
  const topic = topics.find((t) => t.key === key);
  // A topic with posts but no record yet is still a page, so it still gets a card.
  if (!topic && postsInTopic(posts, key).length === 0) return new Response("Not found", { status: 404 });
  return renderCard(
    request,
    sectionCardModel({
      eyebrow: "Topic",
      title: topic?.label ?? key,
      topicColor: topic ? { tone: topic.tone, color: topic.color } : null,
      siteUrl: SITE_URL,
    }),
  );
}
