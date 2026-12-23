import { getSearchIndex, type IndexDocument, type PostItem } from "./api";
import { postPath } from "./cmsPages";
import { parseCoverSpec, type CoverSpec } from "./cover/spec";

/**
 * Hover previews (Extras board): which published page a link points at. Pure, so it is
 * testable without a browser.
 */

/** The page an internal link opens, or null for anything else (external, an anchor, a file). */
export function previewTarget<Page>(href: string, origin: string, byPath: ReadonlyMap<string, Page>): Page | null {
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

/** Another site a link leads to: its name and the page on it, as a reader would say them. Null for a link within this site. */
export function otherSite(href: string, origin: string): { host: string; page: string } | null {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  if (url.origin === origin || !/^https?:$/.test(url.protocol)) return null;
  const path = url.pathname.replace(/\/+$/, "").slice(1);
  return { host: url.hostname.replace(/^www\./, ""), page: decoded(path) };
}

function decoded(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** What the card of a link shows of a page of this site. */
export type LinkedPage = Pick<IndexDocument, "slug" | "href" | "title" | "summary" | "reading_min" | "date" | "topic"> & { cover?: CoverSpec };

/**
 * The posts that `html` links to, as their cards show them. Picked on the server, which has every post at hand: asking for
 * them from the page would be a request for the whole site's list, late for the first card.
 */
export function linkedPosts(html: string, posts: PostItem[]): LinkedPage[] {
  const linked = new Set(Array.from(html.matchAll(/href="(\/writing\/[^"#?]+)/g), ([, path]) => path.replace(/\/$/, "")));
  return posts.flatMap(({ slug, title, summary, reading_min, date, metadata }) => {
    const href = postPath(slug);
    if (!linked.has(href)) return [];
    const topic = typeof metadata?.topic === "string" ? metadata.topic : null;
    return [{ slug, href, title, summary, reading_min, date, topic, cover: parseCoverSpec(metadata?.cover) }];
  });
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
