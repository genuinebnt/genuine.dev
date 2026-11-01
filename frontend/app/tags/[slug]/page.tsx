import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPosts } from "../../../lib/api";
import { postsForTag } from "../../../lib/tags";
import { PageHeader } from "../../../components/ui/PageHeader";
import ArticleTable from "../../../components/ArticleTable";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tag = decodeURIComponent(slug);
  const feed = `/feed.xml?tag=${encodeURIComponent(tag)}`;
  return {
    title: `#${tag}`,
    description: `Posts tagged ${tag}.`,
    alternates: { types: { "application/rss+xml": feed } },
  };
}

export default async function TagDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tag = decodeURIComponent(slug);
  const posts = await getPosts();
  const tagged = postsForTag(posts, tag);
  if (tagged.length === 0) notFound();

  return (
    <div className="projects-shell">
      <div className="list-page-top">
        <PageHeader
          eyebrow="Tag"
          title={`#${tag}`}
          action={
            <span className="series-back-row series-back-row--inline">
              <Link href="/tags" className="series-back">
                ← all tags
              </Link>
              <Link href="/writing" className="series-back">
                all articles →
              </Link>
            </span>
          }
        />
      </div>

      <ArticleTable posts={tagged} />
    </div>
  );
}
