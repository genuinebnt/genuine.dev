import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDoc, getWiki } from "../../../../lib/api";
import { fetchTopicColors, topicColorMap } from "../../../../lib/siteTheme";
import { docWiki } from "../../../../lib/metadata";
import { adjacentWikiBooks } from "../../../../lib/wiki";
import DocArticle from "../../../../components/DocArticle";

export const dynamic = "force-dynamic";

// Every document has a globally-unique slug, so this fetches by `slug`
// directly and renders that chapter's own book, regardless of what `[book]`
// said in the URL — no ancestor-chain validation/redirect (deliberate v1
// scope cut, see the wiki-books plan: a mismatched URL is cosmetically odd,
// never wrong content, since slugs are never ambiguous).

export async function generateMetadata({
  params,
}: {
  params: Promise<{ book: string; slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const doc = await getDoc("wiki", slug);
  if (!doc) return { title: "Not found" };
  return {
    title: doc.title,
    description: doc.summary || `${doc.reading_min} min read on genuine.dev`,
  };
}

export default async function WikiChapter({
  params,
}: {
  params: Promise<{ book: string; slug: string }>;
}) {
  const { slug } = await params;
  const [doc, chapters, topicColors] = await Promise.all([
    getDoc("wiki", slug),
    getWiki(),
    fetchTopicColors(),
  ]);
  if (!doc || doc.kind !== "wiki") notFound();

  const wiki = docWiki(doc.metadata);
  const { book: wikiBook, prev, next } = wiki
    ? adjacentWikiBooks(chapters, wiki.book)
    : { book: undefined, prev: undefined, next: undefined };
  return (
    <DocArticle
      doc={doc}
      wikiBook={wikiBook}
      wikiBookNav={{ prev, next }}
      topicColors={topicColorMap(topicColors)}
    />
  );
}
