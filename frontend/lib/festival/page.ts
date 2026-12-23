import { SCENE } from "./backdrop";
import type { Air, Area, Footer, Part, PartKind } from "./costume";
import type { Box } from "./look";

/** The parts of a page a festival takes to, by what they are. */
const PARTS: [PartKind, string][] = [
  ["tile", "main .ly-tl"],
  ["card", "main :is(.k-lift, .k-kbar, .ly-pn, .rail-row, .cr-card, .svc-card, .cb, .aside)"],
  // The same cards as a phone's pages have them (`_phone-*.scss`).
  ["card", "main :is(.hp-resume, .hp-pick, .pa-card, .pa-lead .pa-cv, .pa-ser, .pa-box, .sq-top, .sq-part, .wk-book, .rdr-next, .ts, .xt-panel, .fo-email, .fo-form, .fo-past)"],
  ["button", "main .k-btn:not(.k-kbar *, .cb *)"],
  ["numeral", "main :is(.ft-num, .hp-no)"],
  ["rule", "main :is(.k-sech .rule, .pa-part > i, .post-rule)"],
  ["ring", "main :is(.ly-bigring, .pa-ring)"],
  // The end of a post: its card, and the medal on it.
  ["card", "main section.done"],
  ["medal", "main .done .fmed"],
  ["parts", "main :is(.sr-parts, .sq-parts)"],
  ["tools", ".rdl-fab"],
  // The card of a page that is not there.
  ["lost", "main .st-frame:has(.st-code)"],
  ["bar", ".dock, .rdr-bar, .post-rail .rdbar > i"],
];
/** The admin's: little, and none of it in a table, a chart or the text being written. */
const ADMIN_PARTS: [PartKind, string][] = [
  ["tile", "main .ly-tl"],
  ["card", "main :is(.lb-bar, .c-tile)"],
  ["heading", "main .ly-page:has(.lb-bar) > .ly-head"],
  ["calendar", "main .c-title"],
  ["bar", ".dock, .statusb"],
];
const HEADER_PARTS: [PartKind, string][] = [
  ["bar", ".hd-ag, .hd-srch, .hd-cta, .hd-chip"],
  ["avatar", ".k-av"],
  ["mark", ".k-logo .k-mk"],
];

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
function holdsNothing(element: Element, area: Area, from = placeOf(element)): boolean {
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

/** How far up the page's tree the words over a part are looked for: they stand in what comes just before it, or before what holds it. */
const LEVELS = 4;
/** Whether no words stand in a stretch over a part, for what is tall enough to reach the line above. */
function isClearOver(element: Element, area: Area): boolean {
  const from = placeOf(element);
  for (let node: Element | null = element, level = 0; node && level < LEVELS && !node.matches("main"); node = node.parentElement, level++)
    if (node.previousElementSibling && !holdsNothing(node.previousElementSibling, area, from)) return false;
  return true;
}

/** How much of a progress ring is full. The large one on a desktop's Home keeps it as a percentage. */
const shareOf = (ring: HTMLElement) => (Number(ring.style.getPropertyValue("--p")) || 0) / (ring.matches(".ly-bigring") ? 100 : 1);

/** The parts of a series in a list: a computer's page and a phone's name them differently. */
const rowsOf = (list: HTMLElement, { top }: PagePlace) =>
  Array.from(list.querySelectorAll<HTMLElement>(".k-part, .sq-part"), (row) => {
    const at = placeOf(row);
    return { y: Math.round(at.top - top + at.height / 2), read: row.matches(".done, [data-state='done']") };
  });
/** Space kept clear on both sides of what stands beside a title. */
const ROOM_MARGIN = 22;
/** The room between a title and whatever else its row holds. */
function roomIn(row: HTMLElement, { left, width }: PagePlace) {
  const [title, next] = row.children;
  const words = document.createRange();
  words.selectNodeContents(title.querySelector("h1") ?? title);
  const x = words.getBoundingClientRect().right / zoom() - left + ROOM_MARGIN;
  const ends = next ? placeOf(next).left - left : width;
  return { x: Math.round(x), w: Math.round(ends - ROOM_MARGIN - x) };
}

/** The parts things lie on. A control that is only its icon, or a bar a phone draws without its box, has no edge for them: snow there would hang in the air. */
const LAIN_ON = new Set<PartKind>(["card", "tile", "bar"]);
const hasEdge = ({ borderTopWidth, backgroundColor }: CSSStyleDeclaration) => parseFloat(borderTopWidth) > 0 || !/^(transparent|rgba\(.*, 0\))$/.test(backgroundColor);

function find(root: ParentNode, kinds: [PartKind, string][]): Found[] {
  return kinds.flatMap(([kind, selector]) =>
    Array.from(root.querySelectorAll<HTMLElement>(selector), (element, index) => {
      const place = placeOf(element);
      const { width: w, height: h } = place;
      const r = Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, h / 2);
      const share = kind === "ring" ? shareOf(element) : 0;
      const fresh = kind === "medal" && element.closest('[data-phase="playing"]') !== null;
      const rows = kind === "parts" ? rowsOf(element, place) : [];
      const room = kind === "heading" || kind === "calendar" ? roomIn(element, place) : null;
      return { kind, element, index, share, fresh, rows, room, place, isEmpty: (area: Area) => holdsNothing(element, area), isClearOver: (area: Area) => isClearOver(element, area), box: { x: 0, y: 0, w: Math.round(w), h: Math.round(h), r } };
    }).filter(({ element, box }) => (box.w > 20 || kind === "mark") && (box.h > 3 || kind === "rule") && element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && (!LAIN_ON.has(kind) || hasEdge(getComputedStyle(element)))),
  );
}

export const pageParts = () => find(document, PARTS);
/** `day` is the festival's own, which the calendar marks. */
export const adminParts = (day?: string) => find(document, day ? [...ADMIN_PARTS, ["day", `main .c-day[data-day$="-${day}"]`]] : ADMIN_PARTS);
export const headerParts = (header: Element) => find(header, HEADER_PARTS);

/**
 * The layer a part's drawing lies in: that of the nearest box that moves by itself (`components/FestivalLayer.tsx`), or `null` when the
 * part only scrolls with the page. A part in a box that moves and has no layer would leave its drawing behind, so it is left alone.
 */
export function layerOf(element: HTMLElement): HTMLElement | "leave" | null {
  for (let up: HTMLElement | null = element; up && up !== document.body; up = up.parentElement) {
    const layer = up.querySelector<HTMLElement>(":scope > .fest-layer");
    if (layer) return layer;
    const style = getComputedStyle(up);
    if (style.position === "sticky" || style.position === "fixed") return "leave";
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

/** The strip Home keeps free for the scene on a phone, or `null` where the scene stands beside the headline. */
export function sceneStrip(main: Element): PagePlace | null {
  const strip = main.querySelector(".hp-scene");
  const at = strip && placeOf(strip);
  return at?.width ? at : null;
}

/** How far something drifting in a margin may reach out of it. */
const OVERHANG = 14;
export type PageAir = Air & {
  /** The columns something can drift in while Home's scene is out of sight. */
  columns: { x: number; w: number }[];
  /** Tells it that the page was scrolled. `clear` is asked about hundreds of flakes in each frame, so it does not look by itself. */
  follow: () => void;
};
/** Finds the page's empty places: its margins, the gaps beside an article, and the ground behind Home's cards. */
export function measureAir(main: Element, home: boolean): PageAir {
  const { w, h } = windowSize();
  const page = [...main.querySelectorAll(".ly-page, .php-page:not([data-side]), .hp")].find((each) => each.checkVisibility()) ?? main;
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
  const strip = home ? sceneStrip(main) : null;
  const stripTop = strip && strip.top + scroll;
  /** How far down the page the scene goes, with the ground under it. */
  const sceneEnds = strip && stripTop !== null ? stripTop + strip.height : headline ? sceneTop + SCENE.height * 2.7 : 0;
  let scrolled = scroll;
  const air: PageAir = {
    overScene: scroll < sceneEnds,
    columns: [[0, left - 10], ...gaps, [w - right + 10, w]].flatMap(([from, to]) => {
      const x = Math.max(0, Math.floor(from - OVERHANG));
      return to > from ? [{ x, w: Math.min(w, Math.ceil(to + OVERHANG)) - x }] : [];
    }),
    follow: () => {
      scrolled = pageScroll();
      air.overScene = scrolled < sceneEnds;
    },
    w,
    h,
    left,
    right,
    clear: (x, y) => {
      if (x < left - 10 || x > w - right + 10) return "margin";
      if (gaps.some(([from, to]) => x > from && x < to)) return "margin";
      if (strip && stripTop !== null) {
        const down = y + scrolled - stripTop;
        return down > 0 && down < strip.height ? "scene" : false;
      }
      if (!headline) return false;
      const down = y + scrolled - sceneTop;
      if (down < 0 || down > SCENE.height * 2.7) return false;
      const inWords = x < headline.left + headline.width + 10 && down > headline.top + scroll - sceneTop - 10 && down < headline.top + headline.height + scroll - sceneTop + 10;
      return inWords ? false : "scene";
    },
  };
  return air;
}
