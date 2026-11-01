import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDoc, getPosts } from "../../../lib/api";
import { fetchTopicColors, topicColorMap } from "../../../lib/siteTheme";
import { fetchSiteProfile } from "../../../lib/siteProfile";
import { PostPage } from "../../../components/post/PostPage";
import { SITE_URL } from "../../../lib/site";
import { postPath } from "../../../lib/cmsPages";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const doc = await getDoc("posts", slug);
  if (!doc) return { title: "Not found" };

  const md = (doc.metadata ?? {}) as Record<string, unknown>;
  const seo = (md.seo ?? {}) as {
    description?: string;
    image?: string;
    canonical?: string;
    noindex?: boolean;
  };
  const description = seo.description || doc.summary || `${doc.reading_min} min read on genuine.dev`;
  const image = seo.image || doc.cover_image || undefined;
  const url = `${SITE_URL}${postPath(slug)}`;

  return {
    title: doc.title,
    description,
    ...(seo.noindex ? { robots: { index: false, follow: false } } : {}),
    alternates: { canonical: seo.canonical || url },
    openGraph: {
      title: doc.title,
      description,
      type: "article",
      url,
      ...(image ? { images: [{ url: image }] } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: doc.title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function Post({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [doc, posts, topicColors, profile] = await Promise.all([
    getDoc("posts", slug),
    getPosts(),
    fetchTopicColors(),
    fetchSiteProfile(),
  ]);
  if (!doc) notFound();
  return (
    <PostPage
      doc={doc}
      posts={posts}
      topicColors={topicColorMap(topicColors)}
      commentsEnabled={profile.comments_enabled}
    />
  );
}
