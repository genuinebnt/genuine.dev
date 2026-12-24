/**
 * The site header's model: its areas, which one a route belongs to, the tier-two tabs,
 * and a reader's progress through each area. Pure, so `Header` stays a view.
 *
 * Mirrors `backend/src/domain/navigation.rs` (settings and the `/api/nav` summary).
 */

import { AUTHOR_TOOLS_HREF, CALENDAR_HREF, EXTEND_HREF, SCREENS_HREF, COLLECTIONS, COLLECTION_ORDER, type Collection } from "./library";
import { shelfViewHref } from "./wiki";
import { word } from "./words";

export type PublicArea = "writing" | "series" | "wiki" | "explore";
export type AdminArea = "library" | "analytics" | "settings";
/** An area whose tabs are pages one swipe apart on a phone: the public ones, and Follow, which has no tab of its own beside them. */
export type PagedArea = PublicArea | "follow";
export type HeaderArea = PagedArea | AdminArea | "home";

export type AreaSetting = { area: PublicArea; enabled: boolean; label: string };
export type HeaderWidgets = {
  search: boolean;
  theme: boolean;
  reading: boolean;
  clock: boolean;
};
export type NavigationSettings = { areas: AreaSetting[]; widgets: HeaderWidgets };

export type NavSummary = {
  writing: string[];
  /** When each of `writing` went out, in Unix seconds. */
  published: number[];
  series: { slug: string; name: string; slugs: string[] }[];
  /** Every wiki book with its pages in reading order. */
  wiki: { book: string; pages: string[] }[];
  new_this_week: number;
  /** Distinct topics the published posts belong to. */
  topics: number;
};

type AreaDefinition = { label: string; href: string; color: string; routes: readonly string[] };

/** An area's colour is its theme's, if one is worn (`Icon.colours`), and otherwise its own. */
export const PUBLIC_AREAS: Record<PublicArea, AreaDefinition> = {
  writing: { label: "Articles", href: "/writing", color: "var(--area-writing, var(--acc))", routes: ["/writing", "/topics"] },
  series: { label: "Series", href: "/series", color: "var(--area-series, var(--vio))", routes: ["/series"] },
  wiki: { label: "Wiki", href: "/wiki", color: "var(--area-wiki, var(--grn))", routes: ["/wiki"] },
  explore: { label: "Explore", href: "/graph", color: "var(--area-explore, var(--fnc))", routes: ["/graph", "/discover", "/glossary", "/guestbook", "/til", "/changelog"] },
};

export const ADMIN_AREAS: Record<AdminArea, AreaDefinition> = {
  library: { label: "Library", href: "/admin", color: "var(--acc)", routes: ["/admin"] },
  analytics: {
    label: "Analytics",
    href: "/admin/analytics",
    color: "var(--fnc)",
    routes: ["/admin/analytics"],
  },
  settings: { label: "Settings", href: "/admin/settings", color: "var(--vio)", routes: ["/admin/settings"] },
};

/** Reached from the Follow button and the footer, not from an area tab, so it is none of the areas Settings orders and names. */
const FOLLOW: AreaDefinition = { label: "Follow", href: "/follow", color: "var(--grn)", routes: ["/follow"] };

const PUBLIC_ORDER: PublicArea[] = ["writing", "series", "wiki", "explore"];

export function defaultNavigation(): NavigationSettings {
  return {
    areas: PUBLIC_ORDER.map((area) => ({ area, enabled: true, label: "" })),
    widgets: { search: true, theme: true, reading: true, clock: true },
  };
}

/** Narrows an untrusted settings value, falling back to the defaults field by field. */
export function parseNavigation(value: unknown): NavigationSettings {
  const fallback = defaultNavigation();
  if (!value || typeof value !== "object") return fallback;
  const raw = value as { areas?: unknown; widgets?: unknown };
  const areas = Array.isArray(raw.areas)
    ? raw.areas.filter(
        (a): a is AreaSetting =>
          !!a && typeof a === "object" && PUBLIC_ORDER.includes((a as AreaSetting).area),
      )
    : [];
  const complete = new Set(areas.map((a) => a.area)).size === PUBLIC_ORDER.length && areas.length === PUBLIC_ORDER.length;
  const widgets = { ...fallback.widgets };
  if (raw.widgets && typeof raw.widgets === "object") {
    for (const key of Object.keys(widgets) as (keyof HeaderWidgets)[]) {
      const flag = (raw.widgets as Record<string, unknown>)[key];
      if (typeof flag === "boolean") widgets[key] = flag;
    }
  }
  return {
    areas: complete
      ? areas.map((a) => ({ area: a.area, enabled: a.enabled !== false, label: typeof a.label === "string" ? a.label : "" }))
      : fallback.areas,
    widgets,
  };
}

const ADMIN_PREFIX = "/admin";

export function isAdminPath(pathname: string): boolean {
  return pathname === ADMIN_PREFIX || pathname.startsWith(`${ADMIN_PREFIX}/`);
}

/** The editor's routes, which bring their own top bar and toolbar. */
export function isEditorPath(pathname: string): boolean {
  return pathname.startsWith(`${ADMIN_PREFIX}/new`) || pathname.startsWith(`${ADMIN_PREFIX}/edit`);
}

/** `/series/{slug}/print`: a series as one clean book page, which brings neither header nor footer. */
export function isSeriesPrintPath(pathname: string): boolean {
  return /^\/series\/[^/]+\/print\/?$/.test(pathname);
}

function matches(pathname: string, route: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`);
}

/** The area a route belongs to. The longest matching route wins, so analytics isn't settings. */
export function areaForPath(pathname: string): HeaderArea {
  const table: [HeaderArea, string][] = isAdminPath(pathname)
    ? (Object.entries(ADMIN_AREAS) as [AdminArea, AreaDefinition][]).flatMap(([id, def]) =>
        def.routes.map((route): [HeaderArea, string] => [id, route]),
      )
    : ([...Object.entries(PUBLIC_AREAS), ["follow", FOLLOW]] as [PagedArea, AreaDefinition][]).flatMap(([id, def]) =>
        def.routes.map((route): [HeaderArea, string] => [id, route]),
      );
  const best = table
    .filter(([, route]) => matches(pathname, route))
    .sort((a, b) => b[1].length - a[1].length)[0];
  return best ? best[0] : "home";
}

/** What an area's tab shows: the small count and what that count means, for the tooltip and for a screen reader. */
export type Progress = { small: string; detail: string };

export const finishedSeries = (summary: NavSummary, read: ReadonlySet<string>) => summary.series.filter(({ slugs }) => slugs.length > 0 && slugs.every((slug) => read.has(slug)));

/** Per-area small count beside the label, and the tooltip's second half. */
export function areaProgress(summary: NavSummary, read: Set<string>): Record<PublicArea, Progress> {
  const readOf = (slugs: string[]) => slugs.filter((s) => read.has(s)).length;
  const writingRead = readOf(summary.writing);
  const seriesDone = finishedSeries(summary, read).length;
  const wikiPages = summary.wiki.flatMap((book) => book.pages);
  const wikiRead = readOf(wikiPages);
  return {
    writing: {
      small: `${writingRead}/${summary.writing.length}`,
      detail: `${writingRead} of ${summary.writing.length} read`,
    },
    series: {
      small: `${seriesDone}/${summary.series.length}`,
      detail: `${seriesDone} of ${summary.series.length} finished`,
    },
    wiki: {
      small: wikiRead > 0 ? String(wikiRead) : "",
      detail: `${wikiRead} of ${wikiPages.length} pages read`,
    },
    explore: { small: "", detail: "the knowledge graph" },
  };
}

/** The five Library tools: they sit after the collections, each with its own small icon (M319; Extend is board A8). */
export type ToolIcon = "calendar" | "glossary" | "guestbook" | "authoring" | "extend" | "screens";

/** `tool` marks a Library tool; `waiting` is a number that only shows when something needs the owner (M301). */
export type HeaderTab = { label: string; href: string; count?: number; tool?: ToolIcon; waiting?: number };

/**
 * Tier-two tabs per area, from the `Header` board, limited to routes that exist.
 * Board tabs whose page isn't built yet (Saved, Unread, Continue reading, Media, …)
 * are added by the phase that builds the page (docs/redesign/PROGRESS.md).
 */
/** Per-reader counts some tabs show: the Library's collections, and the posts this reader has
 *  opened and not finished (Home's Continue reading). */
export type TabCounts = { library?: Record<Collection, number> | null; started?: number; guestbookWaiting?: number };

export function tabsFor(area: HeaderArea, summary: NavSummary | null, counts: TabCounts = {}): HeaderTab[] {
  const { library = null, started = 0, guestbookWaiting = 0 } = counts;
  const count = (n: number | undefined) => (summary ? n : undefined);
  switch (area) {
    case "home":
      return [
        { label: "Featured", href: "/#featured" },
        { label: "Latest", href: "/#latest", count: count(summary?.writing.length) },
        { label: "Continue reading", href: "/#continue", count: started > 0 ? started : undefined },
        { label: "Topics", href: "/topics", count: count(summary?.topics) },
      ];
    case "writing":
      return [
        { label: "All articles", href: "/writing", count: count(summary?.writing.length) },
        { label: "Topics", href: "/topics", count: count(summary?.topics) },
      ];
    case "series":
      return [{ label: "All series", href: "/series", count: count(summary?.series.length) }];
    case "wiki":
      return [
        { label: "Books", href: shelfViewHref("books"), count: count(summary?.wiki.length) },
        { label: "Recently changed", href: shelfViewHref("recent") },
        { label: "Index A–Z", href: shelfViewHref("a-z") },
      ];
    case "explore":
      return [
        { label: "Graph", href: "/graph" },
        // A switched-off one of these is hidden by `_features.scss`.
        ...alsoInExplore().map(({ label, href }) => ({ label, href })),
      ];
    case "follow":
      return [
        { label: "By email", href: FOLLOW_EMAIL_HREF },
        { label: "In a reader app", href: "/follow#feeds" },
      ];
    case "library":
      return [
        ...COLLECTION_ORDER.map((id) => ({ label: COLLECTIONS[id].label, href: COLLECTIONS[id].href, count: library?.[id] })),
        { label: "Calendar", href: CALENDAR_HREF, tool: "calendar" },
        { label: "Glossary", href: "/admin/glossary", tool: "glossary" },
        { label: word("guestbook"), href: "/admin/guestbook", tool: "guestbook", waiting: guestbookWaiting || undefined },
        { label: "Author tools", href: AUTHOR_TOOLS_HREF, tool: "authoring" },
        { label: "Extend", href: EXTEND_HREF, tool: "extend" },
        { label: "Screens", href: SCREENS_HREF, tool: "screens" },
      ];
    case "analytics":
      return [
        { label: "Readers", href: "/admin/analytics" },
        { label: "Server", href: "/admin/analytics/server" },
        { label: "AI", href: "/admin/analytics/ai" },
        { label: "Speed", href: "/admin/analytics/speed" },
      ];
    case "settings":
      return [
        { label: "Site", href: "/admin/settings/site" },
        { label: "Appearance", href: "/admin/settings/appearance" },
        { label: "Navigation", href: "/admin/settings/navigation" },
        { label: "Topics", href: "/admin/settings/topics" },
        { label: "AI", href: "/admin/settings/ai" },
        { label: "Newsletter", href: "/admin/settings/newsletter" },
      ];
  }
}

/** A tab of an area on a phone, where the tabs are pages one swipe apart (Refresh board 55). */
export type PhoneTab = { label: string; href: string; count?: number };

/** Explore's two pages beside the graph, and the third page of Articles: views of a page that a desktop shows at once. */
export const START_HERE_HREF = "/graph?at=start";
export const ALSO_HERE_HREF = "/graph?at=more";
export const MOST_READ_HREF = "/writing?at=most";

/** The Follow page at its email part: what a Subscribe link opens. Hidden with the newsletter (`_features.scss`). */
export const FOLLOW_EMAIL_HREF = "/follow#email";
/** Follow's two pages on a phone. */
export const FOLLOW_PAGES = { email: { label: "By email", href: FOLLOW.href }, feeds: { label: "In a reader app", href: "/follow?by=feed" } } as const;

/** What Explore holds besides the graph, with a line on each for a phone, where they are a page of links. */
export const alsoInExplore = (): { label: string; href: string; note: string }[] => [
  { label: "Discover", href: "/discover", note: "Find a passage by its meaning, not its words." },
  { label: "Glossary", href: "/glossary", note: "Every term the posts explain, in one list." },
  { label: word("til"), href: "/til", note: "Short notes, each from one day." },
  { label: word("guestbook"), href: "/guestbook", note: "Leave a line for the next reader." },
  { label: "Changelog", href: "/changelog", note: "What changed on the site, and when." },
];

export const hasPhonePages = (area: HeaderArea): area is PagedArea => area in PUBLIC_AREAS || area === "follow";

/** An area's tabs on a phone, and which of them a route sits under. */
export function phoneTabsFor(area: PagedArea, pathname: string, summary: NavSummary | null): { tabs: PhoneTab[]; current: number } {
  const count = (n: number | undefined) => (summary ? n : undefined);
  switch (area) {
    case "writing":
      return {
        tabs: [
          { label: "Topics", href: "/topics", count: count(summary?.topics) },
          { label: "All articles", href: "/writing", count: count(summary?.writing.length) },
          { label: "Most read", href: MOST_READ_HREF },
        ],
        current: matches(pathname, "/topics") ? 0 : 1,
      };
    case "series": {
      const series = summary?.series ?? [];
      const tabs = [{ label: "All", href: "/series", count: count(series.length) }, ...series.map(({ slug, name }) => ({ label: name, href: `/series/${slug}` }))];
      return { tabs, current: Math.max(0, tabs.findIndex((tab, index) => index > 0 && matches(pathname, tab.href))) };
    }
    case "wiki":
      return { tabs: tabsFor("wiki", summary), current: 0 };
    case "explore":
      return {
        tabs: [
          { label: "Start here", href: START_HERE_HREF },
          { label: "Graph", href: "/graph" },
          { label: "Also here", href: ALSO_HERE_HREF },
        ],
        current: matches(pathname, "/graph") ? 1 : 2,
      };
    case "follow":
      return { tabs: [FOLLOW_PAGES.email, FOLLOW_PAGES.feeds], current: 0 };
  }
}

/**
 * The tab a route sits under: the longest tab path that prefixes it ("/" and "/admin" only match themselves).
 * Tabs that jump within one page (`/#latest`) share its path; the first of them is current.
 */
export function activeTab(tabs: HeaderTab[], pathname: string): HeaderTab | undefined {
  const pathOf = (tab: HeaderTab) => tab.href.split("#")[0];
  // The roots ("/" and the Library's "/admin") are the first tab of their area, not a prefix of every page under them,
  // so a page with no tab of its own (the assistant) lights none.
  const isRoot = (path: string) => path === "/" || path === ADMIN_PREFIX;
  return tabs
    .filter((t) => (isRoot(pathOf(t)) ? pathname === pathOf(t) : matches(pathname, pathOf(t))))
    .sort((a, b) => pathOf(b).length - pathOf(a).length)[0];
}

export function areaLabel(area: HeaderArea, settings: NavigationSettings): string {
  if (area === "home") return "Home";
  if (area === "follow") return FOLLOW.label;
  if (area in ADMIN_AREAS) return ADMIN_AREAS[area as AdminArea].label;
  const custom = settings.areas.find((a) => a.area === area)?.label.trim();
  if (custom) return custom;
  return area === "writing" ? word("writing") : PUBLIC_AREAS[area as PublicArea].label;
}

export function areaColor(area: HeaderArea): string {
  if (area === "home") return "var(--grn)";
  if (area === "follow") return FOLLOW.color;
  if (area in ADMIN_AREAS) return ADMIN_AREAS[area as AdminArea].color;
  return PUBLIC_AREAS[area as PublicArea].color;
}

/** The parts either side of `slug` in the series it belongs to, or null for a post that is in no series. */
export function seriesNeighbours(summary: NavSummary, slug: string): { name: string; previous: string | null; next: string | null } | null {
  const series = summary.series.find((candidate) => candidate.slugs.includes(slug));
  if (!series) return null;
  const at = series.slugs.indexOf(slug);
  return { name: series.name, previous: series.slugs[at - 1] ?? null, next: series.slugs[at + 1] ?? null };
}

/** The slug of a single readable document on this route, if it is one. */
export function readableSlug(pathname: string): string | null {
  const blog = /^\/writing\/([^/]+)$/.exec(pathname);
  if (blog) return blog[1];
  // A book's own URL is its root page; every other page sits under it.
  const wikiPage = /^\/wiki\/(?:[^/]+\/)?([^/]+)$/.exec(pathname);
  return wikiPage ? wikiPage[1] : null;
}

/** The editor route for the document on this route, if any. A series page is not a
 *  document (a series is its own record); a topic page is edited where topics are managed. */
export function editHref(pathname: string): string | null {
  if (/^\/topics\/[^/]+$/.test(pathname)) return "/admin/settings/topics";
  const slug = readableSlug(pathname);
  return slug ? `/admin/edit/${slug}` : null;
}

/** Fired by the header to open the reading pill's typography panel on reading pages. */
export const OPEN_READING_SETTINGS_EVENT = "open-reading-settings";

/** Fired by ⌘K's "Waiting for you" card to open the bell. */
export const OPEN_NOTIFICATIONS_EVENT = "open-notifications";

/** Fired by the selection menu's Ask ✦ to open the reading companion, which picks up the selected passage. */
export const OPEN_COMPANION_EVENT = "open-companion";

/** Fired by whatever offers the contents of the page being read. */
export const OPEN_CONTENTS_EVENT = "open-contents";

/** Fired by the phone's reading bar for everything else that can be done with the article: listen, share, save. */
export const OPEN_READING_MENU_EVENT = "open-reading-menu";
