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
  // The element's own box and its children's: either one growing changes what is hidden.
  const resized = new ResizeObserver(sync);
  resized.observe(element);
  for (const child of element.children) resized.observe(child);
  element.addEventListener("scroll", sync, { passive: true });
  return () => {
    resized.disconnect();
    element.removeEventListener("scroll", sync);
    delete element.dataset.fade;
    element.removeAttribute("data-fade-start");
    element.removeAttribute("data-fade-end");
  };
}
