import type { NavSummary } from "../../../../lib/navigation";
import type { Place } from "../../../../lib/themeChoices";

/** What the settings show of a theme, one after another. `shows` are the parts to be seen there, whose switches are marked meanwhile. */
type ThemeScreen = {
  label: string;
  shows: readonly Place[];
  path: (on: Subjects) => string;
  /** What is done in the page before it is shown, by the page's own means. */
  arrange?: (page: Window) => void;
};
/** A series with a part to read in it, and a post. */
type Subjects = { series: string | null; post: string | null };

const scrollTo = (selector: string, block: ScrollLogicalPosition) => (page: Window) => page.document.querySelector(selector)?.scrollIntoView({ behavior: "instant", block });

export const SCREENS = {
  home: { label: "Home", shows: ["home", "story", "hidden", "dusk", "cards", "air", "logo", "menu"], path: () => "/" },
  articles: { label: "Articles", shows: ["articles", "cards", "ring"], path: () => "/writing" },
  series: { label: "Series", shows: ["beside", "calm", "series", "ring", "cards"], path: ({ series }) => (series ? `/series/${series}` : "/series") },
  post: { label: "Article", shows: ["blocks", "calm", "line", "air", "series"], path: ({ post }) => (post ? `/writing/${post}` : "/writing"), arrange: (page) => page.scrollTo({ top: page.innerHeight, behavior: "instant" }) },
  finished: { label: "Finished", shows: ["finished", "line"], path: ({ post }) => (post ? `/writing/${post}` : "/writing"), arrange: scrollTo("main section.done", "center") },
  search: { label: "Search", shows: ["search"], path: () => "/", arrange: (page) => page.dispatchEvent(new CustomEvent("open-cmdk")) },
  assistant: { label: "Assistant", shows: ["assistant"], path: () => "/admin/assistant" },
  footer: { label: "Footer", shows: ["footer"], path: () => "/", arrange: scrollTo("footer.ft2", "end") },
  error: { label: "Not found", shows: ["errors"], path: () => "/not-found-in-this-theme", arrange: scrollTo("main .st-frame", "end") },
  admin: { label: "Admin", shows: ["admin", "cards"], path: () => "/admin/calendar" },
} as const satisfies Record<string, ThemeScreen>;
export type ScreenName = keyof typeof SCREENS;
export const SCREEN_NAMES = Object.keys(SCREENS) as ScreenName[];
export const screenOf = (name: ScreenName): ThemeScreen => SCREENS[name];

/** Where a part can be seen: the screen that is shown, or the first other one. */
export const screenWith = (place: Place, now: ScreenName): ScreenName => [now, ...SCREEN_NAMES].find((name) => screenOf(name).shows.includes(place)) ?? now;

/** How many posts the reader in the frame has finished: enough for a scene to have grown. */
const HAS_READ = 14;
/** What the frames are about: the longest series, one of its parts, and what their reader has finished, which leaves some of that series to read. */
export function subjectsOf(site: NavSummary | null): Subjects & { read: string[] } {
  const series = site?.series.reduce<NavSummary["series"][number] | null>((longest, one) => (one.slugs.length > (longest?.slugs.length ?? 0) ? one : longest), null) ?? null;
  const parts = series?.slugs ?? [];
  const begun = parts.slice(0, Math.max(1, Math.ceil(parts.length / 2)));
  const others = (site?.writing ?? []).filter((slug) => !parts.includes(slug));
  return { series: series?.slug ?? null, post: begun[0] ?? others[0] ?? null, read: [...begun, ...others].slice(0, HAS_READ) };
}
