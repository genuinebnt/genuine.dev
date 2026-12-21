import { getDoc } from "../../../lib/api";
import { SITE_URL } from "../../../lib/site";
import { cardModel, socialSettings } from "../../../lib/socialCard";
import { renderCard } from "../../../lib/socialImage";
import { deriveTopic, fetchTopics } from "../../../lib/topic";

/**
 * A published post's share image (`og:image`). The page links it with a hash of what
 * the card draws from in the query, so a cache may keep each version for good.
 */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [doc, topics] = await Promise.all([getDoc("posts", slug), fetchTopics()]);
  if (!doc) return new Response("Not found", { status: 404 });

  const key = deriveTopic(doc.metadata);
  const topic = topics.find((t) => t.key === key);
  return renderCard(
    request,
    cardModel({
      settings: socialSettings(doc.metadata),
      title: doc.title,
      topicLabel: topic?.label ?? key,
      topicColor: topic ? { tone: topic.tone, color: topic.color } : null,
      readingMin: doc.reading_min,
      siteUrl: SITE_URL,
      coverUrl: doc.cover_image,
      coverFocus: doc.metadata?.coverFocus,
    }),
  );
}
