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

/** Records the page now showing; `ScrollMemory` calls it on every route change. */
export function recordVisit(path: string, traversed: boolean): void {
  current = visited(current, path, traversed);
}

/** Whether Back leads to another page of this site. */
export const hasPageBehind = (): boolean => current.at > 0;
