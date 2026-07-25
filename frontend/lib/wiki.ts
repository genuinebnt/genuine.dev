import type { PostItem } from "./api";
import { docWiki } from "./metadata";
import { deriveTopic } from "./topic";

export type WikiNode = {
  slug: string;
  title: string;
  summary: string | null;
  reading_min: number;
  children: WikiNode[];
};

export type WikiBook = {
  book: string;
  title: string;
  summary: string | null;
  topic: string;
  tree: WikiNode[];
};

/**
 * Nests a book's chapters by `parent`, sorting siblings by `order` (ties
 * broken by title for determinism). A chapter whose `parent` doesn't match
 * any other chapter's slug in the book — a dangling pointer, e.g. the
 * parent was deleted or moved elsewhere — is treated as a root rather than
 * dropped, mirroring the backend's `domain::wiki::build_tree`.
 */
type ChapterRow = {
  slug: string;
  title: string;
  summary: string | null;
  reading_min: number;
  parent: string | null;
  order: number;
};

function nestChapters(rows: ChapterRow[]): WikiNode[] {
  const knownSlugs = new Set(rows.map((r) => r.slug));
  const childrenOf = new Map<string | null, ChapterRow[]>();
  for (const row of rows) {
    const parent = row.parent && knownSlugs.has(row.parent) ? row.parent : null;
    const list = childrenOf.get(parent) ?? [];
    list.push(row);
    childrenOf.set(parent, list);
  }

  const visited = new Set<string>();
  function nest(parent: string | null): WikiNode[] {
    const siblings = [...(childrenOf.get(parent) ?? [])];
    siblings.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
    return siblings.map((row) => {
      visited.add(row.slug);
      return {
        slug: row.slug,
        title: row.title,
        summary: row.summary,
        reading_min: row.reading_min,
        children: nest(row.slug),
      };
    });
  }

  const tree = nest(null);

  // A `parent` cycle (a's parent is b, b's parent is a) means neither is
  // ever reachable from the true root, no matter how long `nest` runs — every
  // row in the cycle has a technically "known" parent, so `visited` will
  // never include them. Surface them as extra flat top-level nodes instead
  // of letting the whole unreachable set silently vanish from the tree.
  const orphaned = rows.filter((r) => !visited.has(r.slug));
  orphaned.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  tree.push(
    ...orphaned.map((row) => ({
      slug: row.slug,
      title: row.title,
      summary: row.summary,
      reading_min: row.reading_min,
      children: [] as WikiNode[],
    })),
  );

  return tree;
}

/** Groups published wiki chapters into books by `metadata.wiki.book`. */
export function buildWikiBooks(chapters: PostItem[]): WikiBook[] {
  const byBook = new Map<string, ChapterRow[]>();
  const root = new Map<string, PostItem>();
  for (const chapter of chapters) {
    const wiki = docWiki(chapter.metadata);
    if (!wiki) continue;
    const rows = byBook.get(wiki.book) ?? [];
    rows.push({
      slug: chapter.slug,
      title: chapter.title,
      summary: chapter.summary,
      reading_min: chapter.reading_min,
      parent: wiki.parent,
      order: wiki.order,
    });
    byBook.set(wiki.book, rows);
    if (chapter.slug === wiki.book) root.set(wiki.book, chapter);
  }

  const books: WikiBook[] = [];
  for (const [book, rows] of byBook) {
    const rootChapter = root.get(book);
    books.push({
      book,
      title: rootChapter?.title ?? book,
      summary: rootChapter?.summary ?? null,
      topic: rootChapter ? deriveTopic(rootChapter.metadata) : "",
      tree: nestChapters(rows),
    });
  }
  books.sort((a, b) => a.title.localeCompare(b.title));
  return books;
}

export function findWikiBook(chapters: PostItem[], book: string): WikiBook | undefined {
  return buildWikiBooks(chapters).find((b) => b.book === book);
}

/** The book with `book` slug plus its neighbours in wiki-index order, so chapter
 *  prev/next can chain past a book's own first/last chapter into the next book. */
export function adjacentWikiBooks(
  chapters: PostItem[],
  book: string,
): {
  book: WikiBook | undefined;
  prev: { slug: string; title: string } | undefined;
  next: { slug: string; title: string } | undefined;
} {
  const books = buildWikiBooks(chapters);
  const idx = books.findIndex((b) => b.book === book);
  if (idx < 0) return { book: undefined, prev: undefined, next: undefined };
  const toRef = (b: WikiBook) => ({ slug: b.book, title: b.title });
  return {
    book: books[idx],
    prev: idx > 0 ? toRef(books[idx - 1]) : undefined,
    next: idx < books.length - 1 ? toRef(books[idx + 1]) : undefined,
  };
}

/** Depth-first reading order — the order a reader steps through with book-wide prev/next. */
export function dfsFlatten(tree: WikiNode[]): WikiNode[] {
  const out: WikiNode[] = [];
  for (const node of tree) {
    out.push(node);
    out.push(...dfsFlatten(node.children));
  }
  return out;
}

export function chapterCount(book: WikiBook): number {
  return dfsFlatten(book.tree).length;
}

export function totalWikiReadingMin(book: WikiBook): number {
  return dfsFlatten(book.tree).reduce((sum, n) => sum + n.reading_min, 0);
}
