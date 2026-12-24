import type { Area } from "./costume";

/** `html[data-zoom]` zooms the page: the browser reports boxes on the glass, and a style is written in the page's own pixels. */
export const zoom = () => (document.documentElement as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom || 1;

export type PagePlace = { left: number; top: number; width: number; height: number };
/** Where something is in the window, in the page's own pixels. */
export function placeOf(element: Element): PagePlace {
  const at = element.getBoundingClientRect();
  const z = zoom();
  return { left: at.left / z, top: at.top / z, width: at.width / z, height: at.height / z };
}
export const pageScroll = () => window.scrollY / zoom();
export const windowSize = () => ({ w: document.documentElement.clientWidth / zoom(), h: window.innerHeight / zoom() });

export const CONTROLS = "a, button, input";
/** What else a crack in the ice keeps clear of: a card in the card, the squares of what is read, the cover of a book, and the shapes of a drawing. */
export const DRAWN = "article, img, i, [role='img'], .sr-take-cover, svg :is(rect, path, circle, ellipse, line, polyline, polygon)";
/** Where an element's words are and whatever else is `also` in it, from its own top left corner or that of `from`. */
export function contentsOf(element: Element, also: string, from = placeOf(element)): Area[] {
  const z = zoom();
  const inside = ({ left, top, width, height }: DOMRect): Area => ({ x: left / z - from.left, y: top / z - from.top, w: width / z, h: height / z });
  const boxes: DOMRect[] = [];
  const range = document.createRange();
  const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let text = texts.nextNode(); text; text = texts.nextNode()) {
    // What a closed fold holds is still measured where it would be if it were open.
    if (!text.textContent?.trim() || !text.parentElement?.checkVisibility()) continue;
    range.selectNodeContents(text);
    boxes.push(...range.getClientRects());
  }
  for (const other of element.querySelectorAll(also)) if (other.checkVisibility()) boxes.push(other.getBoundingClientRect());
  return boxes.map(inside);
}

const isUnseen = (color: string) => /^transparent$|[,/] 0\)$/.test(color);
/** Whether something can lie on its top edge: a line or a colour of its own that can be seen. */
export const hasEdge = ({ borderTopWidth, borderTopColor, backgroundColor }: CSSStyleDeclaration) => (parseFloat(borderTopWidth) > 0 && !isUnseen(borderTopColor)) || !isUnseen(backgroundColor);
