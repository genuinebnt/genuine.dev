/**
 * Blocks further down a page rise into place the first time they are scrolled to, so their bars, counts
 * and cells play where the reader can see them. Only blocks that start below the fold are held back:
 * nothing already on screen ever disappears, and Back shows the page as it was left.
 *
 * Holding is done with the Web Animations API, never with attributes: parts of a page can still be
 * hydrating when this runs, and React must find the DOM as the server sent it.
 */

/** What counts as a block: a page's sections and panels. A block inside a held block comes with it. */
export const REVEAL_BLOCKS = "section, .ly-pn";

/** Never held: the text being read, and overlays. */
export const REVEAL_NEVER = ".post-main, .px, dialog, [role=dialog]";

/** Content that arrives this long after a navigation is shown at once: by then it answers something the reader did. */
export const LATE_CONTENT_MS = 2000;

export function startsBelowFold(box: { top: number; height: number }, viewportHeight: number): boolean {
  return box.height > 0 && box.top >= viewportHeight;
}
