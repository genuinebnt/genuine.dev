/**
 * The fade on a strip or list that scrolls: drawn at an edge only while there is more past it, so it never hides the last
 * item of a list that fits. The stylesheet draws it (`[data-fade]`, `_kit.scss`); this says which edges.
 */

export type FadeAxis = "x" | "y";

/** Subpixel layout leaves a strip that fits a fraction of a pixel to scroll. */
const SLACK_PX = 2;

/** Which edges have content past them. `offset` may be negative: a right-to-left strip counts down from 0. */
export function hiddenEdges(offset: number, visible: number, content: number): { start: boolean; end: boolean } {
  const scrolled = Math.abs(offset);
  return { start: scrolled > SLACK_PX, end: content - visible - scrolled > SLACK_PX };
}

/** Keeps `element`'s fades in step with its scroll position and size until the returned function is called. */
export function fadeEdges(element: HTMLElement, axis: FadeAxis): () => void {
  const sync = () => {
    const edges =
      axis === "x"
        ? hiddenEdges(element.scrollLeft, element.clientWidth, element.scrollWidth)
        : hiddenEdges(element.scrollTop, element.clientHeight, element.scrollHeight);
    element.toggleAttribute("data-fade-start", edges.start);
    element.toggleAttribute("data-fade-end", edges.end);
  };
  element.dataset.fade = axis;
  sync();
  // The element's own box and its children's: either one growing changes what is hidden. Children that arrive later (a panel
  // that swaps its sections) are watched from then on.
  const resized = new ResizeObserver(sync);
  resized.observe(element);
  for (const child of element.children) resized.observe(child);
  const added = new MutationObserver((records) => {
    for (const record of records) for (const node of record.addedNodes) if (node instanceof Element) resized.observe(node);
    sync();
  });
  added.observe(element, { childList: true });
  element.addEventListener("scroll", sync, { passive: true });
  // A child that slides into place overflows until it arrives, which changes no box's size.
  element.addEventListener("animationend", sync);
  return () => {
    resized.disconnect();
    added.disconnect();
    element.removeEventListener("scroll", sync);
    element.removeEventListener("animationend", sync);
    delete element.dataset.fade;
    element.removeAttribute("data-fade-start");
    element.removeAttribute("data-fade-end");
  };
}
