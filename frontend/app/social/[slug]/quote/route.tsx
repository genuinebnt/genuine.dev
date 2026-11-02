import { getDoc } from "../../../../lib/api";
import { SITE_URL } from "../../../../lib/site";
import { cardModel, truncateQuote } from "../../../../lib/socialCard";
import { renderCard } from "../../../../lib/socialImage";
import { deriveTopic, fetchTopics } from "../../../../lib/topic";

/** More than any selection a reader makes; stops the query string being used as a free text host. */
const QUERY_MAX = 2000;

/**
 * A quote card for a selection (`?q=`): the same renderer as the post's share image,
 * in the Quote layout with the post's title and topic colour. `?download` sends it as
 * a file.
 */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const url = new URL(request.url);
  const quote = truncateQuote((url.searchParams.get("q") ?? "").slice(0, QUERY_MAX));
  if (!quote) return new Response("Missing quote", { status: 400 });

  const [doc, topics] = await Promise.all([getDoc("posts", slug), fetchTopics()]);
  if (!doc) return new Response("Not found", { status: 404 });

  const key = deriveTopic(doc.metadata);
  const topic = topics.find((t) => t.key === key);
  return renderCard(
    request,
    cardModel({
      settings: { layout: "quote", quote },
      title: doc.title,
      topicLabel: topic?.label ?? key,
      topicColor: topic ? { tone: topic.tone, color: topic.color } : null,
      readingMin: doc.reading_min,
      siteUrl: SITE_URL,
      coverUrl: null,
    }),
    { download: url.searchParams.has("download") ? `${slug}-quote.png` : undefined },
  );
}
