/**
 * The pages this tab has shown since it was loaded, so the reader's own Back button knows whether the page behind it is ours.
 * `document.referrer` cannot say: it keeps the address the tab was opened from, whatever was visited since.
 */

export type VisitTrail = { readonly pages: readonly string[]; readonly at: number };

export const EMPTY_TRAIL: VisitTrail = { pages: [], at: -1 };

/** The trail once `path` is showing. `traversed` is true when Back or Forward brought it, which moves along the trail instead of adding to it. */
export function visited(trail: VisitTrail, path: string, traversed: boolean): VisitTrail {
  const { pages, at } = trail;
  if (pages[at] === path) return trail;
  if (traversed && pages[at - 1] === path) return { pages, at: at - 1 };
  if (traversed && pages[at + 1] === path) return { pages, at: at + 1 };
  // Back past where the tab was loaded: nothing known is behind this page.
  if (traversed) return { pages: [path], at: 0 };
  return { pages: [...pages.slice(0, at + 1), path], at: at + 1 };
}

let current = EMPTY_TRAIL;
/** The address Back or Forward is on its way to; a link followed meanwhile clears it. */
let traversingTo: string | null = null;

const samePage = (a: string, b: string): boolean => {
  const [from, to] = [new URL(a, "http://site"), new URL(b, "http://site")];
  return from.pathname === to.pathname && from.search === to.search;
};

/** The one place that knows a Back or Forward from a new visit: the router says which as a route change starts (`instrumentation-client.ts`). */
export function noteTransition(url: string, kind: "push" | "replace" | "traverse"): void {
  traversingTo = kind === "traverse" ? url : null;
}

/** Whether `url` is another page than the one showing, not another heading of it. */
export const leavesPage = (url: string): boolean => current.pages[current.at] !== new URL(url, "http://site").pathname;

/** Whether the reader had this page before it loaded: a reload, or Back from another site. */
const loadedAgain = (): boolean => performance.getEntriesByType("navigation").some((entry) => ["reload", "back_forward"].includes((entry as PerformanceNavigationTiming).type));

/** Records the page now showing, and returns whether the reader is back on it: by Back or Forward, or by a reload. `ScrollMemory` calls it on every route change. */
export function recordVisit(url: string): boolean {
  const traversed = current === EMPTY_TRAIL ? loadedAgain() : traversingTo !== null && samePage(traversingTo, url);
  traversingTo = null;
  current = visited(current, new URL(url, "http://site").pathname, traversed);
  return traversed;
}

/** Whether Back leads to another page of this site. */
export const hasPageBehind = (): boolean => current.at > 0;
