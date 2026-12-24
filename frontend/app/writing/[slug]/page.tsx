import { headers } from "next/headers";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDoc, getPosts } from "../../../lib/api";
import { typeset } from "../../../lib/typeset";
import { fetchSeries, fetchSeriesList } from "../../../lib/series";
import { fetchSiteProfile } from "../../../lib/siteProfile";
import { fetchTopics } from "../../../lib/topic";
import { withDefaultCovers } from "../../../lib/cover/defaults";
import { PostPage } from "../../../components/post/PostPage";
import { NONCE_HEADER } from "../../../lib/contentPolicy";
import { withoutBackticks } from "../../../lib/inlineCode";
import { SITE_URL } from "../../../lib/site";
import { postPath } from "../../../lib/cmsPages";
import { worldForAll } from "../../../lib/shareTheme";
import { fetchFestivals } from "../../../lib/siteTheme";
import { CARD_HEIGHT, CARD_WIDTH, socialImagePath, socialSettings } from "../../../lib/socialCard";
import { timed } from "../../../lib/speed/timed";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [doc, festivals] = await Promise.all([getDoc("posts", slug), fetchFestivals()]);
  if (!doc) return { title: "Not found" };

  const md = (doc.metadata ?? {}) as Record<string, unknown>;
  const seo = (md.seo ?? {}) as {
    description?: string;
    image?: string;
    canonical?: string;
    noindex?: boolean;
  };
  const description = seo.description || withoutBackticks(doc.summary ?? "") || `${doc.reading_min} min read on genuine.dev`;
  // The owner's own SEO image wins; otherwise the generated social card.
  const image = seo.image || `${SITE_URL}${socialImagePath(slug, doc, worldForAll(festivals))}`;
  const shareTitle = socialSettings(md).title ?? doc.title;
  const url = `${SITE_URL}${postPath(slug)}`;

  return {
    title: doc.title,
    description,
    ...(seo.noindex ? { robots: { index: false, follow: false } } : {}),
    alternates: {
      canonical: seo.canonical || url,
      // A part of a series points readers' feed apps at the series' own feed.
      ...(doc.series
        ? { types: { "application/rss+xml": `/series/${doc.series.slug}.xml`, "application/atom+xml": `/series/${doc.series.slug}.atom` } }
        : {}),
    },
    openGraph: {
      title: shareTitle,
      description,
      type: "article",
      url,
      images: [seo.image ? { url: image } : { url: image, width: CARD_WIDTH, height: CARD_HEIGHT }],
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description,
      images: [image],
    },
  };
}

export default timed(async function Post({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [doc, posts, topics, profile] = await Promise.all([getDoc("posts", slug), getPosts(), fetchTopics(), fetchSiteProfile()]);
  if (!doc) notFound();
  // The whole list only matters to the completion card's "Next:" under a series' last part.
  const [series, seriesList] = doc.series ? await Promise.all([fetchSeries(doc.series.slug), fetchSeriesList()]) : [null, []];
  const nonce = (await headers()).get(NONCE_HEADER) ?? undefined;
  return <PostPage nonce={nonce} doc={typeset(doc)} posts={withDefaultCovers(posts, topics)} series={series} seriesList={seriesList} commentsEnabled={profile.comments_enabled && Boolean(profile.discussions_repo)} brand={profile.brand} />;
});
