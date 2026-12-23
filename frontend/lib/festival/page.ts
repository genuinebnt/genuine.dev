import { SCENE } from "./backdrop";
import type { Air, Area, Footer, Part, PartKind } from "./costume";
import type { Box } from "./look";

/** The parts of a page a festival takes to, by what they are. */
const PARTS: [PartKind, string][] = [
  ["tile", "main .ly-tl"],
  ["card", "main :is(.k-lift, .k-kbar, .ly-pn, .cr-card, .svc-card, .cb, .aside)"],
  // The same cards as a phone's pages have them (`_phone-*.scss`).
  ["card", "main :is(.hp-resume, .hp-pick, .pa-card, .pa-lead .pa-cv, .pa-ser, .pa-box, .sq-top, .sq-part, .wk-book)"],
  ["button", "main .k-btn:not(.k-kbar *, .cb *)"],
  ["numeral", "main .ft-num"],
  ["rule", "main .k-sech .rule"],
  ["ring", "main .ly-bigring"],
  ["tools", ".rdl-fab"],
];
const HEADER_PARTS: [PartKind, string][] = [
  ["bar", ".hd-ag, .hd-srch, .hd-cta, .hd-chip"],
  ["avatar", ".k-av"],
];

/** Whether a box is drawn at all: a phone's header has the bare icon, and snow on an edge nobody sees hangs in the air. */
function isDrawn(element: Element): boolean {
  const { borderTopWidth, borderTopStyle, backgroundColor } = getComputedStyle(element);
  return (parseFloat(borderTopWidth) > 0 && borderTopStyle !== "none") || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(backgroundColor);
}

/** `html[data-zoom]` zooms the page: the browser reports boxes on the glass, and a style is written in the page's own pixels. */
const zoom = () => (document.documentElement as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom || 1;

export type PagePlace = { left: number; top: number; width: number; height: number };
/** Where something is in the window, in the page's own pixels. */
export function placeOf(element: Element): PagePlace {
  const at = element.getBoundingClientRect();
  const z = zoom();
  return { left: at.left / z, top: at.top / z, width: at.width / z, height: at.height / z };
}
export const pageScroll = () => window.scrollY / zoom();
export const windowSize = () => ({ w: document.documentElement.clientWidth / zoom(), h: window.innerHeight / zoom() });

export type Found = Omit<Part, "sheetX"> & { place: PagePlace };

/** Whether no words of an element, and no control, reach into a stretch of its box. */
function holdsNothing(element: Element, area: Area): boolean {
  const from = placeOf(element);
  const reaches = ({ left, top, right, bottom }: DOMRect) => {
    const z = zoom();
    return left / z < from.left + area.x + area.w && right / z > from.left + area.x && top / z < from.top + area.y + area.h && bottom / z > from.top + area.y;
  };
  const range = document.createRange();
  const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let text = texts.nextNode(); text; text = texts.nextNode()) {
    if (!text.textContent?.trim()) continue;
    range.selectNodeContents(text);
    if (Array.from(range.getClientRects()).some(reaches)) return false;
  }
  return !Array.from(element.querySelectorAll("a, button, input")).some((control) => reaches(control.getBoundingClientRect()));
}

function find(root: ParentNode, kinds: [PartKind, string][]): Found[] {
  return kinds.flatMap(([kind, selector]) =>
    Array.from(root.querySelectorAll<HTMLElement>(selector), (element, index) => {
      const place = placeOf(element);
      const { width: w, height: h } = place;
      const r = Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, h / 2);
      const share = kind === "ring" ? (Number(element.style.getPropertyValue("--p")) || 0) / 100 : 0;
      return { kind, element, index, share, place, isEmpty: (area: Area) => holdsNothing(element, area), box: { x: 0, y: 0, w: Math.round(w), h: Math.round(h), r } };
    }).filter(({ element, box }) => box.w > 20 && box.h > 6 && (kind !== "bar" || isDrawn(element)) && element.checkVisibility({ opacityProperty: true, visibilityProperty: true })),
  );
}

export const pageParts = () => find(document, PARTS);
export const headerParts = (header: Element) => find(header, HEADER_PARTS);

/** The nearest ancestor that does not scroll with the page, or `null` when the part does. A part in a list that scrolls by itself is left alone. */
export function holderOf(element: HTMLElement): HTMLElement | "leave" | null {
  for (let up: HTMLElement | null = element; up && up !== document.body; up = up.parentElement) {
    const style = getComputedStyle(up);
    if (style.position === "sticky" || style.position === "fixed") return up;
    if (up !== element && /auto|scroll/.test(style.overflowX + style.overflowY)) return "leave";
  }
  return null;
}

const box = (element: Element | null, from: PagePlace): Box | null => {
  if (!element) return null;
  const at = placeOf(element);
  if (at.width < 4) return null;
  return { x: at.left - from.left, y: at.top - from.top, w: at.width, h: at.height, r: Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, at.height / 2) };
};

/** Where Home's headline ends on the right: the words themselves, not the column they stand in. */
export function headlineEnd(main: Element): number {
  const headline = main.querySelector(".hm-intro h1");
  if (!headline) return 0;
  const words = document.createRange();
  words.selectNodeContents(headline);
  return words.getBoundingClientRect().right / zoom();
}

export function measureFooter(footer: Element): Footer {
  const from = placeOf(footer);
  /** Several posts of one day stand on each other; the day is one bar. */
  const days = new Map<number, Box>();
  for (const bar of footer.querySelectorAll(".ft2-bar")) {
    const at = box(bar, from);
    if (!at) continue;
    const day = days.get(Math.round(at.x));
    const top = Math.min(at.y, day?.y ?? Infinity);
    const bottom = Math.max(at.y + at.h, day ? day.y + day.h : 0);
    days.set(Math.round(at.x), { ...at, y: top, h: bottom - top });
  }
  const bars = [...days.values()];
  return { w: from.width, field: box(footer.querySelector(".ft2-nl"), from), bars, ground: Math.max(0, ...bars.map((bar) => bar.y + bar.h)) };
}

/** Finds the page's empty places: its margins, the gaps beside an article, and the ground behind Home's cards. */
export function measureAir(main: Element, home: boolean): Air {
  const { w, h } = windowSize();
  const page = main.querySelector(".ly-page") ?? main;
  const at = placeOf(page);
  const style = getComputedStyle(page);
  const left = at.left + parseFloat(style.paddingLeft);
  const right = w - (at.left + at.width - parseFloat(style.paddingRight));
  const article = main.querySelector(".post-main");
  const column = article && placeOf(article);
  const gaps = column && column.left > left + 60 ? [[column.left - 26, column.left - 4], [column.left + column.width + 4, column.left + column.width + 26]] : [];
  const words = home ? main.querySelector(".hm-intro > div") : null;
  const headline = words && placeOf(words);
  const scroll = pageScroll();
  const sceneTop = placeOf(main).top + scroll;
  return {
    w,
    h,
    left,
    right,
    clear: (x, y) => {
      if (x < left - 10 || x > w - right + 10) return "margin";
      if (gaps.some(([from, to]) => x > from && x < to)) return "margin";
      if (!headline) return false;
      const down = y + pageScroll() - sceneTop;
      if (down < 0 || down > SCENE.height * 2.7) return false;
      const inWords = x < headline.left + headline.width + 10 && down > headline.top + scroll - sceneTop - 10 && down < headline.top + headline.height + scroll - sceneTop + 10;
      return inWords ? false : "scene";
    },
  };
}
