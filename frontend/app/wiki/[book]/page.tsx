import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDoc, getWiki } from "../../../lib/api";
import { fetchTopicColors, topicColorMap } from "../../../lib/siteTheme";
import { adjacentWikiBooks } from "../../../lib/wiki";
import DocArticle from "../../../components/DocArticle";

export const dynamic = "force-dynamic";

// The book landing page is just the root chapter's own rendered body with
// the tree sidebar attached — no bespoke "book cover" template. A book's
// root chapter has `slug === book` (see `domain::document`'s `metadata.wiki`
// doc comment), so this is really just a wiki chapter page one level up.

export async function generateMetadata({
  params,
}: {
  params: Promise<{ book: string }>;
}): Promise<Metadata> {
  const { book } = await params;
  const doc = await getDoc("wiki", book);
  if (!doc) return { title: "Not found" };
  return {
    title: doc.title,
    description: doc.summary || `${doc.reading_min} min read on genuine.dev`,
  };
}

export default async function WikiBookLanding({
  params,
}: {
  params: Promise<{ book: string }>;
}) {
  const { book } = await params;
  const [doc, chapters, topicColors] = await Promise.all([
    getDoc("wiki", book),
    getWiki(),
    fetchTopicColors(),
  ]);
  if (!doc || doc.kind !== "wiki") notFound();

  const { book: wikiBook, prev, next } = adjacentWikiBooks(chapters, book);
  return (
    <DocArticle
      doc={doc}
      wikiBook={wikiBook}
      wikiBookNav={{ prev, next }}
      topicColors={topicColorMap(topicColors)}
    />
  );
}
