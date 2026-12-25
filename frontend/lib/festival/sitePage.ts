/** The pages a reader can be on. A theme made of many places has another one on each. */
const SECTIONS = ["series", "wiki", "graph", "discover", "topics", "til", "glossary", "guestbook", "changelog", "follow", "status"] as const;
type Section = (typeof SECTIONS)[number];
/** What two of them list has pages of its own: one series, and one topic. */
const SINGLES = { series: "serie", topics: "topic" } as const;
type Single = (typeof SINGLES)[keyof typeof SINGLES];
/** `other` is what no menu leads to: a confirmed address, an old link, the owner's own pages. */
export type SitePage = "home" | "articles" | "post" | Section | Single | "other";
/** The pages with a title that a scene can stand beside, but for Articles, which has the largest one a theme draws (`shelf`). */
export type TitledPage = Section | Single;
export const TITLED: readonly TitledPage[] = [...SECTIONS, ...Object.values(SINGLES)];
export const isTitled = (page: SitePage): page is TitledPage => (TITLED as readonly string[]).includes(page);

export function sitePageAt(path: string): SitePage {
  const [, first = "", second] = path.split("/");
  if (!first) return "home";
  if (first === "writing") return second ? "post" : "articles";
  if (second && (first === "series" || first === "topics")) return SINGLES[first];
  return SECTIONS.find((section) => section === first) ?? "other";
}
