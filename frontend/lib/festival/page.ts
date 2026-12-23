import { SCENE } from "./backdrop";
import type { Air, Area, Footer, Part, PartKind } from "./costume";
import type { Box } from "./look";
import { twoDigits } from "../dates";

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
  ["bar", ".dock, .rdr-bar"],
  // The Articles page: a computer's title row over the insights, a phone's filter row over the newest post.
  ["shelf", "main :is(.ly-head:has(+ .wri-ins), .pa-tools:has(+ .pa-list .pa-lead .pa-cv))"],
];
/** The admin's: little, and none of it in a table, a chart or the text being written. */
const ADMIN_PARTS: [PartKind, string][] = [
  ["tile", "main .ly-tl"],
  ["card", "main :is(.lb-bar, .c-tile)"],
  ["heading", "main .ly-page:has(.lb-bar) > .ly-head"],
  ["calendar", "main .c-title"],
  ["bar", ".dock, .statusb"],
];
/** What a reader or the owner opens over any page, and the header's timer. */
const TOOL_PARTS: [PartKind, string][] = [
  ["search", ".sp-pal"],
  ["panel", ":is(.sp-sheet, .ag-sheet) .k-sheet, .ag-dk, .ag-fl"],
  // The live facts over ⌘K's rows.
  ["lead", ".sp-now > li > .sp-fact"],
  ["key", ".sp-foot .sp-foot-l > kbd"],
  ["empty", ".sp-main:has(.sp-none)"],
  ["welcome", ".ag-wl > .orb"],
  ["thinking", ".bot.working > .av"],
  ["timer", ".hd-tarc, .ft-ring"],
  // Wherever the site shows how far someone is (`components/ui/ProgressLine.tsx`), the owner's pages included.
  ["strip", ".k-line"],
];
const HEADER_PARTS: [PartKind, string][] = [
  ["bar", ".hdr :is(.hd-ag, .hd-srch, .hd-cta, .hd-chip)"],
  ["avatar", ".hdr .k-av"],
  ["mark", ".hdr .k-logo .k-mk"],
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

const CONTROLS = "a, button, input";
/** What else a crack in the ice keeps clear of: a card in the card, and the shapes of a drawing. */
const DRAWN = "article, img, i, svg :is(rect, path, circle, ellipse, line, polyline, polygon)";
/** Where an element's words are and whatever else is `also` in it, from its own top left corner or that of `from`. */
function contentsOf(element: Element, also: string, from = placeOf(element)): Area[] {
  const z = zoom();
  const inside = ({ left, top, width, height }: DOMRect): Area => ({ x: left / z - from.left, y: top / z - from.top, w: width / z, h: height / z });
  const boxes: DOMRect[] = [];
  const range = document.createRange();
  const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let text = texts.nextNode(); text; text = texts.nextNode()) {
    if (!text.textContent?.trim()) continue;
    range.selectNodeContents(text);
    boxes.push(...range.getClientRects());
  }
  for (const other of element.querySelectorAll(also)) boxes.push(other.getBoundingClientRect());
  return boxes.map(inside);
}
/** Whether a stretch of an element's box holds none of them. They are measured once, when a drawing first asks. */
function emptiness(element: Element, also: string, from?: PagePlace): (area: Area) => boolean {
  let contents: Area[] | null = null;
  return (area) => !(contents ??= contentsOf(element, also, from)).some((box) => box.x < area.x + area.w && box.x + box.w > area.x && box.y < area.y + area.h && box.y + box.h > area.y);
}

/** How far up the page's tree the words over a part are looked for: they stand in what comes just before it, or before what holds it. */
const LEVELS = 4;
/** Cards that have something on them already: the scenes of Articles and the calendar stand on some, and a finished post has its medal. */
const TAKEN = ".ly-head + .wri-ins, .c-title + .c-sum > .c-tile, section.done";
/** Whether neither words nor a section's line stand in a stretch over a part, for what is tall enough to reach them. */
function isClearOver(element: Element, area: Area): boolean {
  if (element.matches(TAKEN)) return false;
  const from = placeOf(element);
  for (let node: Element | null = element, level = 0; node && level < LEVELS && !node.matches("main"); node = node.parentElement, level++)
    if (node.previousElementSibling && !emptiness(node.previousElementSibling, `${CONTROLS}, .rule`, from)(area)) return false;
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
/** Space kept clear beside words, and beside a control, whose own edge already keeps a distance. */
const BESIDE_WORDS = 22;
const BESIDE_CONTROL = 6;
/** A scene beside a title keeps together: on a wide row it takes this much of the room, at the end of it, as Home's does. */
const TOGETHER = 540;
const rightOfWords = (element: Element) => {
  const words = document.createRange();
  words.selectNodeContents(element);
  return words.getBoundingClientRect().right / zoom();
};
/**
 * The room for a scene between a page's title and whatever else its row holds, or between the two controls of a phone's filter row. Its
 * floor is the top of the card under the row.
 */
function roomIn(row: HTMLElement, { left, top, width, height }: PagePlace) {
  const [first, next] = row.children;
  const controls = row.matches(".pa-tools");
  const margin = controls ? BESIDE_CONTROL : BESIDE_WORDS;
  const from = controls ? placeOf(first).left + placeOf(first).width : rightOfWords(first.querySelector("h1") ?? first);
  const x = from - left + margin;
  const ends = (next ? placeOf(next).left - left : width) - margin;
  const w = Math.min(ends - x, TOGETHER);
  const under = row.nextElementSibling;
  const card = under?.querySelector(".pa-lead .pa-cv") ?? under;
  const floor = card ? placeOf(card).top - top : height;
  return { x: Math.round(ends - w), w: Math.round(w), floor: Math.round(floor), tall: Math.round(floor - placeOf(row).top + top) };
}

/** The row that a fact over ⌘K's rows stands in, from its own left edge, and how many facts come after it. */
function rowOf(fact: HTMLElement, { left }: PagePlace): Part["row"] {
  const facts = Array.from(fact.closest("ul")?.querySelectorAll<HTMLElement>(".sp-fact") ?? []).filter((one) => one.checkVisibility());
  if (!facts.includes(fact)) return null;
  const [first, last] = [placeOf(facts[0]), placeOf(facts[facts.length - 1])];
  return { x: Math.round(first.left - left), w: Math.round(last.left + last.width - first.left), after: facts.length - 1 - facts.indexOf(fact) };
}

/** The parts things lie on. A control that is only its icon or its words, or a bar a phone draws without its box, has no edge for them: snow there would hang in the air. */
const LAIN_ON = new Set<PartKind>(["card", "tile", "bar", "button"]);
/** The parts whose drawing goes behind the words of the box they are in (`FestivalLayer behind`). */
const BEHIND = new Set<PartKind>(["strip", "empty", "lead"]);
/** The parts with a scene beside a title. */
const BESIDE_TITLE = new Set<PartKind>(["shelf", "heading", "calendar"]);
const isUnseen = (color: string) => /^transparent$|[,/] 0\)$/.test(color);
const hasEdge = ({ borderTopWidth, borderTopColor, backgroundColor }: CSSStyleDeclaration) => (parseFloat(borderTopWidth) > 0 && !isUnseen(borderTopColor)) || !isUnseen(backgroundColor);

function find(kinds: [PartKind, string][]): Found[] {
  return kinds.flatMap(([kind, selector]) =>
    Array.from(document.querySelectorAll<HTMLElement>(selector), (element, index) => {
      const place = placeOf(element);
      const { width: w, height: h } = place;
      const r = Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, h / 2);
      const share = kind === "ring" ? shareOf(element) : 0;
      const fresh = kind === "medal" && element.closest('[data-phase="playing"]') !== null;
      const rows = kind === "parts" ? rowsOf(element, place) : [];
      const room = BESIDE_TITLE.has(kind) ? roomIn(element, place) : null;
      const row = kind === "lead" ? rowOf(element, place) : null;
      return { kind, element, index, share, fresh, rows, room, row, place, isEmpty: emptiness(element, CONTROLS), isClearOver: (area: Area) => isClearOver(element, area), isBare: emptiness(element, `${CONTROLS}, ${DRAWN}`), box: { x: 0, y: 0, w: Math.round(w), h: Math.round(h), r } };
    }).filter(({ element, box }) => (box.w > 20 || kind === "mark" || kind === "key") && (box.h > 3 || kind === "rule" || kind === "strip") && element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && (!LAIN_ON.has(kind) || hasEdge(getComputedStyle(element)))),
  );
}

/** Today by the reader's calendar, `2026-12-25`. */
const dateToday = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => twoDigits(part)).join("-");
};
/** `days` are the festival's own, each a date or the end of one, which the admin's calendar marks, and the header's clock while it is that day. */
export function partsHere(admin: boolean, days: readonly string[]): Found[] {
  const page: [PartKind, string][] = admin ? ADMIN_PARTS : PARTS;
  const own: [PartKind, string][] = [];
  if (admin && days.length) own.push(["day", `main .c-day:is(${days.map((day) => `[data-day$="${day}"]`).join()})`]);
  if (days.some((day) => dateToday().endsWith(day))) own.push(["date", ".hd-clock"]);
  return find([...page, ...TOOL_PARTS, ...HEADER_PARTS, ...own]);
}

/**
 * The layer a part's drawing lies in: that of the nearest box that moves by itself (`components/FestivalLayer.tsx`), or `null` when the
 * part only scrolls with the page. A part in a box that moves and has no layer would leave its drawing behind, so it is left alone.
 */
export function layerOf({ element, kind }: Found): HTMLElement | "leave" | null {
  const inBox = BEHIND.has(kind) ? ":scope > .fest-behind" : ":scope > .fest-layer";
  for (let up: HTMLElement | null = element; up && up !== document.body; up = up.parentElement) {
    const layer = up.querySelector<HTMLElement>(inBox);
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
  return rightOfWords(headline);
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
  const inMargin = (margin: number) => (margin < 12 ? null : { x: Math.min(margin / 2, 20), sway: Math.min(13, margin * 0.3) });
  const [atLeft, atRight] = [inMargin(left), inMargin(right)];
  const air: PageAir = {
    home,
    reading: gaps.length > 0,
    sides: gaps.length ? gaps.map(([from, to]) => ({ x: (from + to) / 2, sway: (to - from) * 0.3 })) : [atLeft, atRight && { ...atRight, x: w - atRight.x }],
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
