import { describe, expect, it } from "vitest";
import type { PostItem, WikiBook } from "./api";
import { bestMatch, changeLabel, filterShelf, locatePage, pagesByDay, pagesByLetter, pagesByRecentChange, pagesByTitle, wikiPagePath } from "./wiki";

function page(slug: string, title: string, updated = "2026-10-01", summary: string | null = null): PostItem {
  return { slug, title, summary, reading_min: 3, date: null, updated };
}

function book(slug: string, title: string, pages: PostItem[]): WikiBook {
  return { slug, title, summary: null, metadata: {}, updated: null, pages };
}

const postgres = book("pg", "Postgres notes", [
  page("pg", "Postgres notes", "2026-09-02"),
  page("explain", "Reading EXPLAIN", "2026-10-12", "Plans, costs and the buffers line"),
]);
const rust = book("rust", "Rust interview prep", [page("rust", "Rust interview prep", "2026-10-12"), page("traits", "Traits")]);

describe("wikiPagePath", () => {
  it("serves a book's root page at the book's own URL", () => {
    expect(wikiPagePath("pg", "pg")).toBe("/wiki/pg");
    expect(wikiPagePath("pg", "explain")).toBe("/wiki/pg/explain");
  });
});

describe("locatePage", () => {
  it("finds the page's book and its place in reading order", () => {
    const found = locatePage([postgres, rust], "traits");
    expect(found?.book.slug).toBe("rust");
    expect(found?.index).toBe(1);
  });

  it("returns null for a page on no shelf", () => {
    expect(locatePage([postgres], "missing")).toBeNull();
  });
});

describe("shelf views", () => {
  it("lists every page alphabetically across books", () => {
    expect(pagesByTitle([postgres, rust]).map((p) => p.page.slug)).toEqual(["pg", "explain", "rust", "traits"]);
  });

  it("lists the most recently changed first, ties by title", () => {
    expect(pagesByRecentChange([postgres, rust]).map((p) => p.page.slug)).toEqual([
      "explain",
      "rust",
      "traits",
      "pg",
    ]);
  });

  it("puts pages changed on one day together, newest day first", () => {
    expect(pagesByDay([postgres, rust]).map(({ day, pages }) => [day, pages.length])).toEqual([["2026-10-12", 2], ["2026-10-01", 1], ["2026-09-02", 1]]);
  });

  it("files pages under their first letter, accents and digits included", () => {
    const odd = book("odd", "Odd", [page("eleve", "Élève"), page("c10k", "10k connections"), page("exit", "Exit codes")]);
    expect(pagesByLetter([odd]).map(({ letter, pages }) => [letter, pages.map((p) => p.page.slug)])).toEqual([["#", ["c10k"]], ["E", ["eleve", "exit"]]]);
  });
});

describe("filterShelf", () => {
  it("keeps a whole book when its title matches", () => {
    expect(filterShelf([postgres, rust], "postgres")).toEqual([postgres]);
  });

  it("narrows a book to the pages whose title or summary match", () => {
    const [only] = filterShelf([postgres, rust], "buffers");
    expect(only.slug).toBe("pg");
    expect(only.pages.map((p) => p.slug)).toEqual(["explain"]);
  });

  it("drops books with nothing matching", () => {
    expect(filterShelf([postgres, rust], "raft")).toEqual([]);
  });
});

describe("changeLabel", () => {
  it("signs a change in length and names the rest", () => {
    expect(changeLabel({ date: "2026-10-12", change: "resized", words: 42 })).toBe("+42 words");
    expect(changeLabel({ date: "2026-10-12", change: "resized", words: -1 })).toBe("−1 word");
    expect(changeLabel({ date: "2026-09-02", change: "created" })).toBe("created");
  });
});

describe("bestMatch", () => {
  it("prefers the page titled exactly as typed over an earlier partial match", () => {
    expect(bestMatch([rust, book("t", "Trait objects", [page("t", "Trait objects")])], "traits")?.page.slug).toBe("traits");
  });

  it("opens a book's overview when the query names the book", () => {
    expect(bestMatch([postgres, rust], "interview")?.page.slug).toBe("rust");
  });

  it("falls back to a summary match and finds nothing for an empty or unknown query", () => {
    expect(bestMatch([postgres], "buffers")?.page.slug).toBe("explain");
    expect(bestMatch([postgres], "  ")).toBeNull();
    expect(bestMatch([postgres], "kafka")).toBeNull();
  });
});
