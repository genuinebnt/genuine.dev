import type { PostItem } from "./api";
import { monthName, twoDigits } from "./dates";
import { DEFAULT_QUERY, groupByMonth, groupByYear, type WritingQuery } from "./writing";

/** The pages of Articles on a phone, in the order they lie: Topics, All articles, Most read. */
export const ARTICLE_PAGES = { topics: 0, all: 1, most: 2 } as const;

/** Which of them an address asks for. */
export function articlesPageAt(pathname: string, params: URLSearchParams): number {
  if (pathname === "/topics") return ARTICLE_PAGES.topics;
  return params.get("at") === "most" ? ARTICLE_PAGES.most : ARTICLE_PAGES.all;
}

const SHOWN: Record<WritingQuery["state"], string> = { all: "All posts", unread: "Unread", started: "Started", read: "Read", saved: "Saved" };
const LONG: Record<WritingQuery["length"], string | null> = { any: null, short: "short", long: "long" };
const PART: Record<WritingQuery["kind"], string | null> = { all: null, series: "in a series", standalone: "standalone" };
const ORDER: Record<WritingQuery["sort"], string | null> = { newest: null, oldest: "oldest first", shortest: "shortest first", longest: "longest first" };

/** What the list shows, in words, for the button that changes it: "Unread, systems, oldest first". `topic` is the name of the one asked for. */
export function filterWords(query: WritingQuery, topic?: string): string {
  const words = [topic, query.q && `“${query.q}”`, query.tag && `#${query.tag}`, LONG[query.length], PART[query.kind], query.week && "one week", ORDER[query.sort]].filter((word) => Boolean(word));
  if (query.state !== "all" || words.length === 0) words.unshift(SHOWN[query.state]);
  const text = words.join(", ");
  return text[0].toUpperCase() + text.slice(1);
}

/** Whether the list is every post in its usual order, whatever it is drawn as. */
export function showsEverything(query: WritingQuery): boolean {
  const { view: _view, page: _page, ...asked } = query;
  return Object.entries(asked).every(([key, value]) => value === DEFAULT_QUERY[key as keyof typeof asked]);
}

/** A stretch of the list under one heading. `key` is its place to jump to. */
export type PostGroup = { key: string; name: string; posts: PostItem[] };

/** The list under its months, or under one heading when it does not follow the calendar. */
export function postGroups(posts: PostItem[], sort: WritingQuery["sort"]): PostGroup[] {
  if (posts.length === 0) return [];
  if (sort === "shortest" || sort === "longest") return [{ key: sort, name: sort === "shortest" ? "Shortest first" : "Longest first", posts }];
  // The year is said once it is not the newest one.
  const year = posts.map((post) => post.date?.slice(0, 4) ?? "").reduce((a, b) => (a > b ? a : b));
  return groupByMonth(posts).map(({ month, posts: own }) => {
    if (month === "undated") return { key: month, name: "Undated", posts: own };
    const name = monthName(Number(month.slice(5, 7)));
    return { key: month, name: month.startsWith(year) ? name : `${name} ${month.slice(0, 4)}`, posts: own };
  });
}

export type YearOfPosts = { year: string; total: number; months: { key: string; name: string; count: number }[] };

/** Each year's twelve months with how many of `posts` came out in them, for the pages that jump to one. */
export function yearsOfPosts(posts: PostItem[]): YearOfPosts[] {
  return groupByYear(posts)
    .filter(({ year }) => /^\d{4}$/.test(year))
    .map(({ year, posts: own }) => ({
      year,
      total: own.length,
      months: Array.from({ length: 12 }, (_, at) => {
        const key = `${year}-${twoDigits(at + 1)}`;
        return { key, name: monthName(at + 1), count: own.filter((post) => post.date?.startsWith(key)).length };
      }),
    }));
}
