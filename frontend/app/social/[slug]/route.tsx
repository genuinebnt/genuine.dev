import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SocialCardArt } from "../../../components/social/SocialCardArt";
import { getDoc } from "../../../lib/api";
import { SITE_URL } from "../../../lib/site";
import { CARD_HEIGHT, CARD_WIDTH, cardModel, socialSettings } from "../../../lib/socialCard";
import { deriveTopic, fetchTopics } from "../../../lib/topic";

/** Read once per server: the fonts never change while it runs. */
const fonts = Promise.all(
  [
    ["Inter", "Inter-Regular.ttf", 400],
    ["Inter", "InterDisplay-ExtraBold.ttf", 800],
    ["JetBrains Mono", "JetBrainsMono-Medium.ttf", 500],
  ].map(async ([name, file, weight]) => ({
    name: name as string,
    data: await readFile(join(process.cwd(), "assets", "og", file as string)),
    weight: weight as 400 | 500 | 800,
    style: "normal" as const,
  })),
);

/**
 * A published post's share image (`og:image`). The page links it with the post's
 * last-saved date in the query, so a cache may keep each version for good.
 */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [doc, topics] = await Promise.all([getDoc("posts", slug), fetchTopics()]);
  if (!doc) return new Response("Not found", { status: 404 });

  const key = deriveTopic(doc.metadata);
  const topic = topics.find((t) => t.key === key);
  const model = cardModel({
    settings: socialSettings(doc.metadata),
    title: doc.title,
    topicLabel: topic?.label ?? key,
    topicColor: topic ? { tone: topic.tone, color: topic.color } : null,
    readingMin: doc.reading_min,
    siteUrl: SITE_URL,
    coverUrl: doc.cover_image,
  });
  return new ImageResponse(<SocialCardArt model={model} />, {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    fonts: await fonts,
    headers: {
      "cache-control": new URL(request.url).searchParams.has("v")
        ? "public, max-age=31536000, immutable"
        : "public, max-age=3600",
    },
  });
}
