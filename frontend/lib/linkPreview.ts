import { getSearchIndex, type IndexDocument } from "./api";

/**
 * Hover previews (Extras board): which published page a link points at. Pure, so it is
 * testable without a browser.
 */

/** The page an internal link opens, or null for anything else (external, an anchor, a file). */
export function previewTarget(
  href: string,
  origin: string,
  byPath: ReadonlyMap<string, IndexDocument>,
): IndexDocument | null {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
  return byPath.get(path) ?? null;
}

/** The wiki page whose title is the glossary term, so its card can say "Open in wiki" (M144). */
export function wikiPageFor(term: string, pages: ReadonlyMap<string, IndexDocument>): IndexDocument | null {
  const wanted = term.trim().toLowerCase();
  for (const page of pages.values()) {
    if (page.kind === "wiki" && page.title.trim().toLowerCase() === wanted) return page;
  }
  return null;
}

// One copy of the published pages per visit; the server answers 304 until something is published.
let pages: Promise<Map<string, IndexDocument>> | null = null;

/** Every published page by path, shared by the link and glossary cards. */
export function publishedPages(): Promise<Map<string, IndexDocument>> {
  pages ??= getSearchIndex().then(
    (index) => new Map(index.documents.map((doc) => [doc.href, doc])),
    () => {
      pages = null;
      return new Map();
    },
  );
  return pages;
}
