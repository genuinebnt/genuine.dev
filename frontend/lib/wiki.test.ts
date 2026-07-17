import { describe, expect, it } from "vitest";
import type { PostItem } from "./api";
import { buildWikiBooks, chapterCount, dfsFlatten, findWikiBook, totalWikiReadingMin } from "./wiki";

function chapter(overrides: Partial<PostItem> & { book?: string; parent?: string | null; order?: number } = {}): PostItem {
  const { book, parent, order, ...rest } = overrides;
  return {
    slug: rest.slug ?? "intro",
    title: rest.title ?? "Intro",
    summary: rest.summary ?? null,
    reading_min: rest.reading_min ?? 1,
    date: rest.date ?? null,
    metadata: book ? { wiki: { book, parent: parent ?? null, order: order ?? 1 } } : rest.metadata,
  };
}

describe("buildWikiBooks", () => {
  it("groups chapters by book, nested and sorted by order", () => {
    const chapters = [
      chapter({ slug: "hacktricks-notes", title: "HackTricks Notes", book: "hacktricks-notes", parent: null, order: 1 }),
      chapter({ slug: "sqli", title: "SQLi", book: "hacktricks-notes", parent: null, order: 2 }),
      chapter({ slug: "xss", title: "XSS", book: "hacktricks-notes", parent: null, order: 1 }),
    ];
    const books = buildWikiBooks(chapters);
    expect(books).toHaveLength(1);
    expect(books[0].book).toBe("hacktricks-notes");
    expect(books[0].title).toBe("HackTricks Notes");
    const rootSlugs = books[0].tree.map((n) => n.slug);
    expect(rootSlugs).toEqual(["hacktricks-notes", "xss", "sqli"]);
  });

  it("nests a chapter under its parent", () => {
    const chapters = [
      chapter({ slug: "web-attacks", title: "Web Attacks", book: "notes", parent: null, order: 1 }),
      chapter({ slug: "sqli", title: "SQLi", book: "notes", parent: "web-attacks", order: 1 }),
    ];
    const books = buildWikiBooks(chapters);
    const root = books[0].tree.find((n) => n.slug === "web-attacks");
    expect(root?.children.map((n) => n.slug)).toEqual(["sqli"]);
  });

  it("excludes chapters without wiki metadata", () => {
    const chapters = [chapter({ slug: "not-wiki", metadata: {} })];
    expect(buildWikiBooks(chapters)).toEqual([]);
  });

  it("treats a chapter pointing at a missing parent as a root instead of dropping it", () => {
    const chapters = [chapter({ slug: "orphan", book: "notes", parent: "does-not-exist", order: 1 })];
    const books = buildWikiBooks(chapters);
    expect(books[0].tree.map((n) => n.slug)).toEqual(["orphan"]);
  });

  it("surfaces a two-chapter parent cycle as extra roots instead of vanishing", () => {
    const chapters = [
      chapter({ slug: "a", book: "notes", parent: "b", order: 1 }),
      chapter({ slug: "b", book: "notes", parent: "a", order: 1 }),
    ];
    const books = buildWikiBooks(chapters);
    const slugs = books[0].tree.map((n) => n.slug).sort();
    expect(slugs).toEqual(["a", "b"]);
  });
});

describe("findWikiBook", () => {
  it("finds a book by its slug", () => {
    const chapters = [chapter({ slug: "notes", book: "notes", parent: null, order: 1 })];
    expect(findWikiBook(chapters, "notes")?.book).toBe("notes");
    expect(findWikiBook(chapters, "missing")).toBeUndefined();
  });
});

describe("dfsFlatten", () => {
  it("visits a parent before its children and preserves sibling order", () => {
    const chapters = [
      chapter({ slug: "root", book: "notes", parent: null, order: 1 }),
      chapter({ slug: "a", book: "notes", parent: "root", order: 1 }),
      chapter({ slug: "a1", book: "notes", parent: "a", order: 1 }),
      chapter({ slug: "b", book: "notes", parent: "root", order: 2 }),
    ];
    const tree = buildWikiBooks(chapters)[0].tree;
    expect(dfsFlatten(tree).map((n) => n.slug)).toEqual(["root", "a", "a1", "b"]);
  });
});

describe("chapterCount and totalWikiReadingMin", () => {
  it("counts every chapter in the tree, nested included, and sums reading time", () => {
    const chapters = [
      chapter({ slug: "root", book: "notes", parent: null, order: 1, reading_min: 2 }),
      chapter({ slug: "a", book: "notes", parent: "root", order: 1, reading_min: 3 }),
      chapter({ slug: "a1", book: "notes", parent: "a", order: 1, reading_min: 5 }),
    ];
    const book = buildWikiBooks(chapters)[0];
    expect(chapterCount(book)).toBe(3);
    expect(totalWikiReadingMin(book)).toBe(10);
  });
});
