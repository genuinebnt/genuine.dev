/**
 * Which sections Home shows, in what order, and how Latest is drawn before a reader picks list or cards
 * (Settings → Home). Mirrors `backend/src/domain/home_layout.rs`.
 */
export type HomeSectionKey = "hero" | "latest" | "most-read" | "series" | "topics" | "month";
export type CardStyle = "cover" | "list";

export type HomeSection = { key: HomeSectionKey; on: boolean; style?: CardStyle };
export type HomeLayout = { sections: HomeSection[] };

export const DEFAULT_HOME_LAYOUT: HomeLayout = {
  sections: [
    { key: "hero", on: true },
    { key: "latest", on: true, style: "cover" },
    { key: "most-read", on: true },
    { key: "series", on: true },
    { key: "topics", on: true },
    { key: "month", on: true },
  ],
};

/** The words the builder and its preview use for each section. */
export const HOME_SECTION_LABELS: Record<HomeSectionKey, string> = {
  hero: "Hero",
  latest: "Latest",
  "most-read": "Most read",
  series: "Series",
  topics: "Topics",
  month: "Your month",
};

/** What a section holds, for the line under its name in the preview. */
export const HOME_SECTION_NOTES: Record<HomeSectionKey, string> = {
  hero: "Intro, the featured story and where you left off",
  latest: "The newest posts, with filters",
  "most-read": "This month's most-read posts",
  series: "Your series, with progress",
  topics: "A card for each topic",
  month: "The year at a glance",
};

/** The card style a reader starts Latest in, which their own pick overrides. */
export const latestView = (layout: HomeLayout): "grid" | "list" =>
  layout.sections.find((section) => section.key === "latest")?.style === "list" ? "list" : "grid";

/** The sections to draw, in order. The hero is always first, whatever a stored layout says. */
export function visibleSections(layout: HomeLayout): HomeSectionKey[] {
  return layout.sections.filter((section) => section.on || section.key === "hero").map((section) => section.key);
}
