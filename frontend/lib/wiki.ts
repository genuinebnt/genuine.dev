import type { PostItem, WikiBook, WikiHistoryEntry } from "./api";
import { formatDay } from "./dates";
import { plural } from "./plural";

/** Where a page of `book` is served: the book's own URL for its root page, under it otherwise. */
export function wikiPagePath(book: string, slug: string): string {
  return slug === book ? `/wiki/${book}` : `/wiki/${book}/${slug}`;
}

/** The book holding `slug`, and the page's place in its reading order. */
export function locatePage(books: WikiBook[], slug: string): { book: WikiBook; index: number } | null {
  for (const book of books) {
    const index = book.pages.findIndex((page) => page.slug === slug);
    if (index >= 0) return { book, index };
  }
  return null;
}

export function readCount(book: WikiBook, read: Set<string>): number {
  return book.pages.filter((page) => read.has(page.slug)).length;
}

/** The ways the shelf can be listed, as on the board's segmented control and header tabs. */
export type ShelfView = "books" | "a-z" | "recent";

/** The shelf in `view`; the view lives in the URL so the header tabs and the page agree. */
export function shelfViewHref(view: ShelfView): string {
  return view === "books" ? "/wiki" : `/wiki?view=${view}`;
}

/** The view a `?view=` value asks for; anything else is the default, Books. */
export function parseShelfView(param: string | null | undefined): ShelfView {
  return param === "a-z" || param === "recent" ? param : "books";
}

/** A page listed outside its book card (the A–Z and recent views), with its book. */
export type ShelvedPage = { page: PostItem; book: WikiBook };

function everyPage(books: WikiBook[]): ShelvedPage[] {
  return books.flatMap((book) => book.pages.map((page) => ({ page, book })));
}

export function pagesByTitle(books: WikiBook[]): ShelvedPage[] {
  return everyPage(books).sort((a, b) => a.page.title.localeCompare(b.page.title, "en"));
}

/** Newest change first; ties read in title order so the list doesn't shuffle. */
export function pagesByRecentChange(books: WikiBook[]): ShelvedPage[] {
  return everyPage(books).sort(
    (a, b) => b.page.updated.localeCompare(a.page.updated, "en") || a.page.title.localeCompare(b.page.title, "en"),
  );
}

/** The recently changed pages under the day they changed, newest day first. */
export function pagesByDay(books: WikiBook[]): { day: string; pages: ShelvedPage[] }[] {
  const days: { day: string; pages: ShelvedPage[] }[] = [];
  for (const entry of pagesByRecentChange(books)) {
    const day = entry.page.updated.slice(0, 10);
    if (days.at(-1)?.day !== day) days.push({ day, pages: [] });
    days.at(-1)?.pages.push(entry);
  }
  return days;
}

/** Every page under the letter its title starts with; titles that start with anything else share "#", at the front. */
export function pagesByLetter(books: WikiBook[]): { letter: string; pages: ShelvedPage[] }[] {
  const letters = new Map<string, ShelvedPage[]>();
  for (const entry of pagesByTitle(books)) {
    const first = entry.page.title.trim().normalize("NFD").charAt(0).toUpperCase();
    const letter = /\p{L}/u.test(first) ? first : "#";
    letters.set(letter, [...(letters.get(letter) ?? []), entry]);
  }
  return [...letters].sort(([a], [b]) => (a === "#" ? -1 : b === "#" ? 1 : a.localeCompare(b, "en"))).map(([letter, pages]) => ({ letter, pages }));
}

/**
 * Books narrowed to `query`. A book whose title matches keeps every page; otherwise it keeps
 * the pages whose title or summary match, and drops out when none do.
 */
export function filterShelf(books: WikiBook[], query: string): WikiBook[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return books;
  const matches = (text: string | null) => (text ?? "").toLowerCase().includes(needle);
  return books.flatMap((book) => {
    if (matches(book.title)) return [book];
    const pages = book.pages.filter((page) => matches(page.title) || matches(page.summary));
    return pages.length > 0 ? [{ ...book, pages }] : [];
  });
}

/**
 * The page the shelf's Find button opens: the one titled exactly `query`, else the first with it in
 * the title, else the first that matches at all.
 */
export function bestMatch(books: WikiBook[], query: string): ShelvedPage | null {
  const needle = query.trim().toLowerCase();
  if (!needle) return null;
  const found = everyPage(filterShelf(books, query));
  const title = ({ page }: ShelvedPage) => page.title.toLowerCase();
  return found.find((hit) => title(hit) === needle) ?? found.find((hit) => title(hit).includes(needle)) ?? found[0] ?? null;
}

/** `2026-10-12` → `12 Oct`, read as a calendar day so no timezone shifts it. */
export function shortDay(isoDay: string): string {
  return formatDay(isoDay);
}

/** What a History row says a version changed. */
export function changeLabel(entry: WikiHistoryEntry): string {
  switch (entry.change) {
    case "created":
      return "created";
    case "retitled":
      return "retitled";
    case "edited":
      return "edited";
    case "resized":
      return `${entry.words > 0 ? "+" : "−"}${plural(Math.abs(entry.words), "word")}`;
  }
}
