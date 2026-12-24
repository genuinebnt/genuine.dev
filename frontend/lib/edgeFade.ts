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

type Strip = { element: HTMLElement; axis: FadeAxis; focusable: boolean };

const edgesOf = ({ element, axis }: Strip) =>
  axis === "x"
    ? hiddenEdges(element.scrollLeft, element.clientWidth, element.scrollWidth)
    : hiddenEdges(element.scrollTop, element.clientHeight, element.scrollHeight);

/** Reads every strip before it marks one: marking first makes the browser lay the page out again for the next one it reads. */
function sync(strips: Iterable<Strip>) {
  const read = [...strips].map((strip) => ({ ...strip, edges: edgesOf(strip) }));
  for (const { element, focusable, edges } of read) {
    element.toggleAttribute("data-fade-start", edges.start);
    element.toggleAttribute("data-fade-end", edges.end);
    if (!focusable) continue;
    if (edges.start || edges.end) element.tabIndex = 0;
    else element.removeAttribute("tabindex");
  }
}

/** The strips whose fades depend on the size of a box: its own and its parent's. */
const dependents = new WeakMap<Element, Set<Strip>>();
let sizes: ResizeObserver | undefined;

/** One observer for the whole page, so a long post's many strips are told of their sizes together. It also reports each box once at the start. */
function watchSize(box: Element, strip: Strip) {
  sizes ??= new ResizeObserver((entries) => sync(new Set(entries.flatMap(({ target }) => [...(dependents.get(target) ?? [])]))));
  const strips = dependents.get(box) ?? new Set();
  dependents.set(box, strips.add(strip));
  sizes.observe(box);
}

function unwatchSize(box: Element, strip: Strip) {
  const strips = dependents.get(box);
  strips?.delete(strip);
  if (strips?.size === 0) sizes?.unobserve(box);
}

/**
 * Keeps `element`'s fades in step with its scroll position and size until the returned function is called. With `focusable` the
 * keyboard reaches it while there is more to scroll to, for a strip that holds nothing to tab to itself.
 */
export function fadeEdges(element: HTMLElement, axis: FadeAxis, focusable = false): () => void {
  const strip: Strip = { element, axis, focusable };
  const syncThis = () => sync([strip]);
  element.dataset.fade = axis;
  // The element's own box and its children's: either one growing changes what is hidden. Children that arrive later (a panel
  // that swaps its sections) are watched from then on.
  watchSize(element, strip);
  for (const child of element.children) watchSize(child, strip);
  const swapped = new MutationObserver((records) => {
    for (const { addedNodes, removedNodes } of records) {
      for (const node of removedNodes) if (node instanceof Element) unwatchSize(node, strip);
      for (const node of addedNodes) if (node instanceof Element) watchSize(node, strip);
    }
    syncThis();
  });
  swapped.observe(element, { childList: true });
  element.addEventListener("scroll", syncThis, { passive: true });
  // A child that slides into place overflows until it arrives, which changes no box's size.
  element.addEventListener("animationend", syncThis);
  return () => {
    swapped.disconnect();
    for (const box of [element, ...element.children]) unwatchSize(box, strip);
    element.removeEventListener("scroll", syncThis);
    element.removeEventListener("animationend", syncThis);
    delete element.dataset.fade;
    element.removeAttribute("data-fade-start");
    element.removeAttribute("data-fade-end");
  };
}
