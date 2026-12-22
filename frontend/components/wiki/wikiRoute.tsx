import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDoc, getWikiBooks, getWikiHistory } from "../../lib/api";
import { withoutBackticks } from "../../lib/inlineCode";
import { locatePage } from "../../lib/wiki";
import WikiPage from "./WikiPage";

/** Metadata for the wiki page `slug`, shared by a book's own URL and its pages' URLs. */
export async function wikiPageMetadata(slug: string): Promise<Metadata> {
  const doc = await getDoc("wiki", slug);
  if (!doc) return { title: "Not found" };
  return { title: doc.title, description: withoutBackticks(doc.summary ?? "") || `${doc.reading_min} min read on genuine.dev` };
}

/** Renders the wiki page `slug`. Slugs are unique site-wide, so the page decides its own book. */
export async function renderWikiPage(slug: string) {
  const [doc, books, history] = await Promise.all([getDoc("wiki", slug), getWikiBooks(), getWikiHistory(slug)]);
  const place = doc && doc.kind === "wiki" ? locatePage(books, slug) : null;
  if (!doc || !place) notFound();
  return (
    <WikiPage
      doc={doc}
      books={books}
      book={place.book}
      index={place.index}
      history={history}
    />
  );
}
