/**
 * The Library board's model (docs/redesign Library): collections, filters, sorting,
 * the head tiles, the up-next list and the board columns. Pure, so the page stays a view.
 */
import type { AdminItem, DocumentViews } from "./admin/types";
import type { DocStatus } from "./lifecycle";
import { docWiki } from "./metadata";
import { deriveTopic } from "./topic";
import { word } from "./words";
import { formatDay, formatTime, formatWeekday, getTimeSettings, weekColumn } from "./dates";

export type Collection = "everything" | "posts" | "series" | "wiki" | "pages" | "til";

type CollectionDefinition = {
  label: string;
  href: string;
  color: string;
  /** Document kinds in the collection; `null` is every kind. */
  kinds: readonly string[] | null;
  why: string;
};

export const COLLECTIONS: Record<Collection, CollectionDefinition> = {
  everything: { label: "Everything", href: "/admin", color: "var(--acc)", kinds: null, why: "" },
  posts: { label: "Posts", href: "/admin/posts", color: "var(--acc)", kinds: ["post"], why: "Articles and series parts." },
  series: {
    label: "Series",
    href: "/admin/series",
    color: "var(--vio)",
    kinds: ["post"],
    why: "Order parts, write the description, mark complete.",
  },
  wiki: { label: "Wiki", href: "/admin/wiki", color: "var(--grn)", kinds: ["wiki"], why: "Reorder chapters by drag." },
  pages: { label: "Pages", href: "/admin/pages", color: "var(--fnc)", kinds: ["page"], why: "" },
  // A getter: the owner can rename the section (Settings → Features and words) after this module loaded.
  til: { get label() { return word("til"); }, href: "/admin/til", color: "var(--acc)", kinds: ["til"], why: "Short notes between posts." },
};

export const COLLECTION_ORDER: Collection[] = ["everything", "posts", "series", "wiki", "pages", "til"];

export const IMAGES_HREF = "/admin/images";
export const TRASH_HREF = "/admin/trash";
export const CALENDAR_HREF = "/admin/calendar";
export const AUTHOR_TOOLS_HREF = "/admin/tools";
export const EXTEND_HREF = "/admin/extend";
export const SCREENS_HREF = "/admin/screens";

/** Whether `path` is a Library collection, Images, the Trash, the Calendar or Author tools: board pages that bring their own frame. */
export function isLibraryRoute(path: string): boolean {
  return (
    path === IMAGES_HREF ||
    path === TRASH_HREF ||
    path === CALENDAR_HREF ||
    path === AUTHOR_TOOLS_HREF ||
    path === EXTEND_HREF ||
    path === SCREENS_HREF ||
    COLLECTION_ORDER.some((id) => COLLECTIONS[id].href === path)
  );
}

export type LibraryRow = AdminItem & { views: number; views30d: number; readToEnd: number | null };

/** Attaches view counts; a document with no recorded views has zero, and no read depth. */
export function withViews(items: AdminItem[], views: DocumentViews | null): LibraryRow[] {
  const bySlug = new Map((views?.documents ?? []).map((v) => [v.slug, v]));
  return items.map((item) => ({
    ...item,
    views: bySlug.get(item.slug)?.views ?? 0,
    views30d: bySlug.get(item.slug)?.views_30d ?? 0,
    readToEnd: bySlug.get(item.slug)?.read_to_end ?? null,
  }));
}

/** The collection's documents; Series holds the posts that are parts of a series. */
export function inCollection(rows: LibraryRow[], collection: Collection): LibraryRow[] {
  const kinds = COLLECTIONS[collection].kinds;
  const own = kinds ? rows.filter((r) => kinds.includes(r.kind)) : rows;
  return collection === "series" ? own.filter((r) => r.series !== null) : own;
}

export type StatusFilter = "all" | DocStatus;

export function topicOf(row: Pick<AdminItem, "metadata">): string {
  return deriveTopic(row.metadata);
}

/** Matches the board's search: title, slug, topic or tag. */
export function matchesQuery(row: LibraryRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const tags = Array.isArray(row.metadata.tags) ? (row.metadata.tags as unknown[]).map(String) : [];
  return (
    row.title.toLowerCase().includes(q) ||
    row.slug.includes(q) ||
    topicOf(row).includes(q) ||
    tags.some((t) => t.toLowerCase().includes(q))
  );
}

/** Whether a series passes the board's filter: its name matches the search, or
 *  one of its parts passes both the search and the status. */
export function seriesMatches(name: string, parts: LibraryRow[], status: StatusFilter, query: string, since = ""): boolean {
  const q = query.trim().toLowerCase();
  if (status === "all" && !since && (!q || name.toLowerCase().includes(q))) return true;
  return filterRows(parts, status, query, since).length > 0;
}

/** Whether a row was last changed on or after the start of `since` (a `YYYY-MM-DD` day in the owner's zone); no `since` keeps every row. */
export function changedSince(row: Pick<AdminItem, "updated_at">, since: string): boolean {
  if (!since) return true;
  const start = new Date(`${since}T00:00`).getTime();
  return Number.isNaN(start) || Date.parse(row.updated_at) >= start;
}

export function filterRows(rows: LibraryRow[], status: StatusFilter, query: string, since = ""): LibraryRow[] {
  return rows.filter((r) => (status === "all" || r.status === status) && matchesQuery(r, query) && changedSince(r, since));
}

export type SortKey = "updated" | "published" | "views" | "title";

export const SORT_LABELS: Record<SortKey, string> = {
  updated: "Updated",
  published: "Published",
  views: "Views",
  title: "Title",
};

/** When a row goes or went live: its publish date, else its scheduled time. */
function liveAt(row: AdminItem): string {
  return row.published_at ?? row.scheduled_at ?? "";
}

export function sortRows(rows: LibraryRow[], key: SortKey): LibraryRow[] {
  const sorted = [...rows];
  switch (key) {
    case "updated":
      return sorted.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    case "published":
      return sorted.sort((a, b) => liveAt(b).localeCompare(liveAt(a)));
    case "views":
      return sorted.sort((a, b) => b.views - a.views || a.title.localeCompare(b.title));
    case "title":
      return sorted.sort((a, b) => a.title.localeCompare(b.title));
  }
}

/** A draft nobody has touched for this long is stale. */
export const STALE_DRAFT_DAYS = 14;
const DAY_MS = 86_400_000;

export function isStaleDraft(row: AdminItem, now: Date): boolean {
  return row.status === "draft" && now.getTime() - Date.parse(row.updated_at) >= STALE_DRAFT_DAYS * DAY_MS;
}

/** Scheduled rows, soonest first. */
export function upNext(rows: AdminItem[]): AdminItem[] {
  return rows
    .filter((r) => r.status === "scheduled" && r.scheduled_at)
    .sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""));
}

export type LibraryTiles = {
  published: number;
  publishedThisMonth: number;
  drafts: number;
  staleDrafts: number;
  scheduled: number;
  nextScheduledAt: string | null;
};

export function libraryTiles(rows: AdminItem[], now: Date): LibraryTiles {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const published = rows.filter((r) => r.status === "published");
  const queue = upNext(rows);
  return {
    published: published.length,
    publishedThisMonth: published.filter((r) => r.published_at && Date.parse(r.published_at) >= monthStart).length,
    drafts: rows.filter((r) => r.status === "draft").length,
    staleDrafts: rows.filter((r) => isStaleDraft(r, now)).length,
    scheduled: queue.length,
    nextScheduledAt: queue[0]?.scheduled_at ?? null,
  };
}

/** Percent change, or `null` when there's nothing to compare against. */
export function trendPercent(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/** 48.2k, 1,874, 312. */
export function formatCount(n: number): string {
  if (n >= 10_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return n.toLocaleString("en-US");
}

/** "1.9k": the phone's narrow columns, which the board writes compactly from 1,000. */
export function compactCount(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "Tue 09:00" within the coming week, else "12 Nov · 09:00". */
export function slotLabel(iso: string, now: Date): string {
  const at = new Date(iso);
  const time = formatTime(at, { local: true });
  const withinWeek = at.getTime() - now.getTime() < 7 * DAY_MS;
  return withinWeek ? `${formatWeekday(at, { local: true })} ${time}` : `${monthDay(at)} · ${time}`;
}

/** "12 Nov", or "2026-11-12": the day in the owner's date style. */
export function monthDay(at: Date): string {
  return formatDay(at, { local: true });
}

/** "4 s ago", "2 h ago", "yesterday", "16 d ago" (within a month), else "Oct 26". */
export function relativeTime(iso: string, now: Date): string {
  const at = new Date(iso);
  const seconds = Math.max(0, Math.round((now.getTime() - at.getTime()) / 1000));
  if (seconds < 60) return `${seconds} s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h ago`;
  const days = Math.floor(seconds / 86_400);
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} d ago`;
  return monthDay(at);
}

/** "in 3d", "in 5h", "today": how far off a scheduled time is. */
export function countdown(iso: string, now: Date): string {
  const ms = Date.parse(iso) - now.getTime();
  if (ms >= DAY_MS) return `in ${Math.floor(ms / DAY_MS)}d`;
  if (ms >= 3_600_000) return `in ${Math.floor(ms / 3_600_000)}h`;
  return "soon";
}

/** The grey line under a title: kind, then where it sits or when it goes out. */
export function rowSubtitle(row: AdminItem, bookTitles: Map<string, string>, now: Date): string {
  const parts: string[] = [row.kind];
  const book = docWiki(row.metadata)?.book;
  if (row.status === "scheduled" && row.scheduled_at) parts.push(slotLabel(row.scheduled_at, now));
  else if (row.kind === "wiki" && book && book !== row.slug) parts.push(bookTitles.get(book) ?? book);
  else parts.push(`${row.reading_min} min`);
  return parts.join(" · ");
}

/** Board columns, one per lifecycle state; a card moves between them by drag. */
export const BOARD_COLUMNS: { status: DocStatus; label: string; color: string }[] = [
  { status: "draft", label: "Drafting", color: "var(--warn)" },
  { status: "scheduled", label: "Scheduled", color: "var(--vio)" },
  { status: "published", label: "Live", color: "var(--grn)" },
];

/** Counts for the rail and the header tabs. */
export function collectionCounts(rows: AdminItem[]): Record<Collection, number> {
  const counts = {} as Record<Collection, number>;
  for (const collection of COLLECTION_ORDER) {
    const kinds = COLLECTIONS[collection].kinds;
    counts[collection] = kinds ? rows.filter((r) => kinds.includes(r.kind)).length : rows.length;
  }
  // Series counts series, as the rail does; a series with no parts yet isn't in the rows.
  counts.series = new Set(rows.flatMap((r) => (r.series ? [r.series.slug] : []))).size;
  return counts;
}

/** Slugs from `from` to `to` inclusive in list order; just `to` when `from` is not in the list. */
export function rangeBetween(order: string[], from: string, to: string): string[] {
  const a = order.indexOf(from);
  const b = order.indexOf(to);
  if (a === -1 || b === -1) return [to];
  return order.slice(Math.min(a, b), Math.max(a, b) + 1);
}

/** `action` is a button; a task that only counts down (a post going out today) has `countdown` and links from its title. */
export type TodayTask = {
  tone: "vio" | "warn" | "grn";
  title: string;
  detail: string;
  href?: string;
  countdown?: string;
  action?: { label: string; href?: string; status?: StatusFilter };
};

/** What needs doing now: what goes out today, drafts gone stale, and the oldest draft to finish. */
export function todayTasks(rows: AdminItem[], now: Date): TodayTask[] {
  const tasks: TodayTask[] = [];
  const startOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  for (const row of upNext(rows)) {
    if (Date.parse(row.scheduled_at ?? "") >= startOfTomorrow) break;
    tasks.push({
      tone: "vio",
      title: row.title,
      detail: `goes out ${slotLabel(row.scheduled_at ?? "", now)}`,
      href: `/admin/edit/${row.slug}`,
      countdown: countdown(row.scheduled_at ?? "", now),
    });
  }
  const stale = rows.filter((row) => isStaleDraft(row, now)).sort((a, b) => a.updated_at.localeCompare(b.updated_at));
  if (stale.length > 0) {
    tasks.push({
      tone: "warn",
      title: `${stale.length} ${stale.length === 1 ? "draft" : "drafts"} untouched for ${STALE_DRAFT_DAYS} days`,
      detail: "finish them or let them go",
      action: { label: "Show", status: "draft" },
    });
    tasks.push({ tone: "grn", title: `Finish “${stale[0].title}”`, detail: "your oldest draft", action: { label: "Open", href: `/admin/edit/${stale[0].slug}` } });
  }
  return tasks;
}

const WEEK_DAY_MS = 7 * DAY_MS;

/** 00:00 of the first day of the week `now` falls in (the owner's choice, Monday by default), in the browser's time zone. */
function startOfWeek(now: Date): Date {
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  first.setDate(first.getDate() - weekColumn(first.getDay()));
  return first;
}

export type WeekSummary = {
  /** "14–20 Dec": the week the card talks about. */
  range: string;
  published: { count: number; reads: number };
  drafts: { count: number; latestTitle: string | null };
};

/** The phone Library's "This week" card: what went out since Monday and what is still being written. */
export function weekSummary(rows: LibraryRow[], now: Date): WeekSummary {
  const monday = startOfWeek(now);
  const sunday = new Date(monday.getTime() + WEEK_DAY_MS - DAY_MS);
  const sameMonth = monday.getMonth() === sunday.getMonth();
  const range = sameMonth && getTimeSettings().date_style === "day_month" ? `${monday.getDate()}–${monthDay(sunday)}` : `${monthDay(monday)}–${monthDay(sunday)}`;
  const publishedThisWeek = rows.filter(
    (row) => row.status === "published" && row.published_at !== null && Date.parse(row.published_at) >= monday.getTime(),
  );
  const drafts = rows.filter((row) => row.status === "draft").sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return {
    range,
    published: { count: publishedThisWeek.length, reads: publishedThisWeek.reduce((sum, row) => sum + row.views, 0) },
    drafts: { count: drafts.length, latestTitle: drafts[0]?.title ?? null },
  };
}

/** One phone row's right-hand figure and its grey line under the title, by what the document is. */
export function phoneRowFacts(row: LibraryRow, bookTitles: Map<string, string>, now: Date): { label: string; color: string; figure: string; detail: string } {
  const topic = topicOf(row);
  if (row.kind === "wiki") {
    const book = docWiki(row.metadata)?.book;
    return { label: "wiki", color: "var(--fnc)", figure: "wiki", detail: book && book !== row.slug ? `in ${bookTitles.get(book) ?? book}` : "book page" };
  }
  if (row.status === "draft") {
    return { label: "draft", color: "var(--warn)", figure: relativeTime(row.updated_at, now).replace(" ago", ""), detail: `${row.reading_min} min read${topic ? ` · ${topic}` : ""}` };
  }
  if (row.status === "scheduled" && row.scheduled_at) {
    const at = new Date(row.scheduled_at);
    const time = `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
    return { label: "scheduled", color: "var(--vio)", figure: formatWeekday(at, { local: true }), detail: topic ? `${time} · ${topic}` : time };
  }
  return {
    label: "live",
    color: "var(--grn)",
    figure: compactCount(row.views),
    detail: row.readToEnd === null ? `${row.reading_min} min read${topic ? ` · ${topic}` : ""}` : `${row.readToEnd}% read to end`,
  };
}
