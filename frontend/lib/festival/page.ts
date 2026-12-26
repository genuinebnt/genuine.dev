import { SCENE } from "./backdrop";
import type { Air, Area, Footer, Part, PartKind } from "./costume";
import type { Box } from "./look";
import { framedBlocks, onTop } from "./blocks";
import { twoDigits } from "../dates";
import type { Place } from "../themeChoices";
import { PHONE_QUERY } from "../phone";
import { CONTROLS, DRAWN, contentsOf, hasEdge, pageScroll, placeOf, windowSize, type PagePlace } from "./measure";
import { rightOfWords, roomIn, roomWithin, stripOver } from "./room";
import { sitePageAt } from "./sitePage";

/** The lines beside the names of sections. */
const LINES = ".k-sech .rule, .pa-part > i, .post-rule";
/** What the page draws without a word in it: the short notes' strip of weeks. */
const CHARTS = ".sn-weeks";
/** The card of an error page: what is wrong is written on it (`Fault`). */
const LOST: [PartKind, string] = ["lost", "main .st-frame[data-lost]"];
/** An error in place of a page keeps that page's address, Home's too. */
export const showsError = (main: Element) => main.querySelector(".st-frame[data-lost]") !== null;
/** What an author wrote. It has a switch of its own in the settings. */
const ARTICLE = ".px-body";
/** An article's end, which is a stack of cards too. */
const END = ".post-end";
/** The parts of a series in the middle of its page, or all of that page on a phone. */
const SERIES = ".sr-page .ly-cp, .php-page:has(> .sq-parts)";
/** The cards of the panels left and right of a page. What the graph says about a node is one card. */
const PANEL = ".post-rail.r, .ly-lp .rail-list, .ly-rp:not(.gr-insp-card)";
/** What is read from top to bottom. Its blocks are found by their frames (`framedBlocks`), and nothing in them is dressed by itself. */
const READ = [ARTICLE, END, SERIES, PANEL].join();
/** Where only the first of a stack is dressed while the owner has it calm. Every card at the side is dressed all the time. */
const CALM = [ARTICLE, END, SERIES].join();
const NOT_READ = `:not(:is(${READ}) *)`;
/** What a phone has at the foot of the window. */
const AT_FOOT = ".dock, .rdr-bar";
/** The parts of a page a festival takes to, by what they are. */
const PARTS: [PartKind, string][] = [
  ["tile", "main .ly-tl"],
  ["card", `main :is(.k-lift, .k-kbar, .ly-pn, .rail-row, .cr-card, .wri-table)${NOT_READ}`],
  // The same cards as a phone's pages have them (`_phone-*.scss`).
  ["card", `main :is(.hp-resume, .pa-pick, .pa-card, .pa-lead .pa-cv, .pa-ser, .pa-box, .pa-top, .wk-book, .rdr-next, .ts, .tp-follow, .xt-panel, .fo-email, .fo-form, .fo-past)${NOT_READ}`],
  ["button", `main .k-btn:not(.k-kbar *)${NOT_READ}`],
  ["numeral", "main :is(.ft-num, .pa-no)"],
  ["rule", `main :is(${LINES})`],
  ["ring", "main :is(.ly-bigring, .pa-ring)"],
  // On the card at the end of a post, which is one of its blocks.
  ["medal", "main .done .fmed"],
  ["parts", "main :is(.sr-parts, .sq-parts)"],
  ["tools", ".rdl-fab"],
  LOST,
  ["bar", AT_FOOT],
  // The Articles page: a computer's title row over the insights, a phone's filter row over the newest post.
  ["shelf", "main :is(.ly-head:has(+ .wri-ins), .pa-tools:has(+ .pa-list .pa-lead .pa-cv))"],
  // Every other page: a computer's title row or its large card, and what a phone's page begins with.
  ["place", "main :is(.ly-head:not(:has(+ .wri-ins)), .hero-pn, .xt-head, .su)"],
  ["place", "main :is(.pa-head, .php-page > .pa-top:first-child)"],
];
/** The admin's: on its panels and beside its titles, and none of it on a button, in a table or a chart, or on the text being written. */
const ADMIN_PARTS: [PartKind, string][] = [
  ["tile", "main .ly-tl"],
  // A list on the left, the panels beside it, and the notices over them.
  ["card", "main :is(.rail-row, .ly-pn, .nal-card, .lb-sug, .lb-bar, .set-insight, .k-ai-card, .ax-kpi, .c-tile, .c-card, .lb-week, .lb-rows, .set-nav ul):not(.ly-pn *, .at-page *)"],
  // Beside the text being written: whether it is ready, and its settings.
  ["card", "main .ed-sheet > :is(.ed-ready, .ed-group)"],
  // Author tools, Extend, the assistant and the phone's folded notices have boxes of their own.
  ["card", "main :is(.at-page > section, .ab-sec, .ag-cb, .ag-styl, .ag-set, .ag-mem > .add, .nal-fold > summary)"],
  // Each area has its own scene beside its titles: the Library, the calendar with the settings, and Analytics.
  ["heading", "main .ly-page > .ly-head:not(.ax-head, :has(> .set-pick))"],
  ["calendar", "main :is(.c-title, .ly-page > .ly-head:has(> .set-pick))"],
  ["shelf", "main .ax-head"],
  ["bar", ".dock, .statusb"],
  // Who is not signed in sees this and nothing else of the admin.
  LOST,
];
/** What a reader or the owner opens over any page. */
const TOOL_PARTS: [PartKind, string][] = [
  ["search", ".sp-pal"],
  ["panel", ":is(.sp-sheet, .ag-sheet) .k-sheet, .ag-dk, .ag-fl"],
  // The live facts over ⌘K's rows.
  ["lead", ".sp-now > li > .sp-fact"],
  ["key", ".sp-foot .sp-foot-l > kbd"],
  ["empty", ".sp-main:has(.sp-none)"],
  ["welcome", ".ag-wl > .orb"],
  ["thinking", ".bot.working > .av"],
  // Wherever the site shows how far someone is (`components/ui/ProgressLine.tsx`), the owner's pages included.
  ["strip", ".k-line"],
];
const HEADER_PARTS: [PartKind, string][] = [
  ["bar", ".hdr :is(.hd-ag, .hd-srch, .hd-cta, .hd-chip)"],
  ["avatar", ".hdr .k-av"],
  // Wherever it leads Home: the header, the phone's tabs, the footer and the sign-in page.
  ["mark", ".k-mk"],
];

/** Which switch in the settings each part goes with. The admin has one for all of its pages, so a scene beside a title there asks for that. */
const SWITCH_OF: Record<Exclude<PartKind, "panel" | "card">, Place> = {
  tile: "cards",
  button: "cards",
  numeral: "cards",
  bar: "cards",
  tools: "cards",
  rule: "series",
  parts: "beside",
  ring: "ring",
  medal: "finished",
  shelf: "articles",
  place: "places",
  heading: "admin",
  calendar: "admin",
  day: "admin",
  lost: "errors",
  search: "search",
  lead: "search",
  key: "search",
  empty: "search",
  welcome: "assistant",
  thinking: "assistant",
  strip: "line",
  avatar: "logo",
  mark: "logo",
  date: "logo",
};
/** The title on a phone's Articles page. */
const OF_ARTICLES = ":has(+ .pa-tools)";
function switchOf(kind: PartKind, element: Element): Place {
  if (kind === "panel") return element.closest(".sp-sheet") ? "search" : "assistant";
  if (kind === "card") return element.closest(ARTICLE) ? "blocks" : "cards";
  if (kind === "place" && element.matches(OF_ARTICLES)) return "articles";
  return SWITCH_OF[kind];
}

export type Found = Omit<Part, "sheetX"> & { place: PagePlace; over: string };

/** Whether a stretch of an element's box holds none of them. They are measured once, when a drawing first asks. */
function emptiness(element: Element, also: string, from?: PagePlace): (area: Area) => boolean {
  let contents: Area[] | null = null;
  return (area) => !(contents ??= contentsOf(element, also, from)).some((box) => box.x < area.x + area.w && box.x + box.w > area.x && box.y < area.y + area.h && box.y + box.h > area.y);
}

/** How far up the page's tree the words over a part are looked for: they stand in what comes just before it, or before what holds it. */
const LEVELS = 4;
/** Whether a box cuts off what reaches out of its top, as a phone's row of cards does that is moved sideways. */
const cutsOff = (holder: Element, from: PagePlace, area: Area) => getComputedStyle(holder).overflowY !== "visible" && placeOf(holder).top - from.top > area.y;
/** A part and what holds it, as far up as that. */
function* upFrom(element: Element) {
  for (let node: Element | null = element, level = 0; node && level < LEVELS && !node.matches("main"); node = node.parentElement, level++) yield node;
}
/** Where the page begins under the header, for what is in it. */
const topOf = (element: Element) => {
  const main = element.closest("main");
  return main ? placeOf(main).top : -Infinity;
};
/** Whether something in a stretch over a part is seen whole and reaches neither words nor a section's line. */
function isClearOver(element: Element, area: Area): boolean {
  const from = placeOf(element);
  // The header lies over whatever reaches out of the page's top.
  if (from.top + area.y < topOf(element)) return false;
  for (const node of upFrom(element))
    if (node !== element && cutsOff(node, from, area)) return false;
    else if (node.previousElementSibling && !emptiness(node.previousElementSibling, `${CONTROLS}, ${LINES}, ${CHARTS}`, from)(area)) return false;
  return true;
}
/** Boxes further over a part than this take no room from what stands on it. */
const NEAR = 40;
/** How much is free over a part up to the box above it, up to the header, or for a part of the header up to the edge of the window. */
function roomOver(element: Element): number {
  const { top, left, width } = placeOf(element);
  const header = element.closest(".hdr");
  if (header) return top - placeOf(header).top;
  const gapTo = (other: Element) => {
    const at = placeOf(other);
    const gap = top - at.top - at.height;
    return at.width && at.left < left + width && at.left + at.width > left && gap >= -1 ? gap : Infinity;
  };
  const gapToBox = (other: Element) => {
    const gap = gapTo(other);
    return gap < NEAR && hasEdge(getComputedStyle(other)) ? gap : Infinity;
  };
  for (const node of upFrom(element))
    for (let before = node.previousElementSibling; before; before = before.previousElementSibling) {
      if (gapTo(before) >= NEAR) continue;
      // What only holds boxes, as a row of notices does, has no edge itself.
      const gap = Math.min(gapToBox(before), ...Array.from(before.querySelectorAll("*"), gapToBox));
      if (gap < NEAR) return gap;
    }
  const underHeader = top - topOf(element);
  return underHeader < NEAR ? underHeader : Infinity;
}
/** How tall the boxes are that come before a card: when one is added or grows, as a notice does that arrives late, what stands on the card may have to go. */
const overCard = (element: Element): string => Array.from(upFrom(element), ({ previousElementSibling: before }) => (before ? Math.round(placeOf(before).height) : "")).join();

/** How much of a progress ring is full. The large one on a desktop's Home keeps it as a percentage. */
const shareOf = (ring: HTMLElement) => (Number(ring.style.getPropertyValue("--p")) || 0) / (ring.matches(".ly-bigring") ? 100 : 1);

/** The parts of a series in a list: a computer's page and a phone's name them differently. */
const rowsOf = (list: HTMLElement, { top }: PagePlace) =>
  Array.from(list.querySelectorAll<HTMLElement>(".k-part, .sq-part"), (row) => {
    const at = placeOf(row);
    return { y: Math.round(at.top - top + at.height / 2), read: row.matches(".done, [data-state='done']") };
  });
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
export const BESIDE_TITLE = new Set<PartKind>(["shelf", "place", "heading", "calendar"]);
/** The line under a phone's tabs, which stand so close over it that someone going along it would be hidden behind them. */
const UNDER_TABS = ".hdr.paged > .k-line";
/** Cards that have something on them already: a finished post has its medal, and the scene beside a title stands on the card under it. */
const TAKEN = "section.done";
/** Titles that do not stand in a row of their own: in a page's large card, or right on the page. */
const NO_ROW = ".hero-pn, .su";
/** The room beside a title. A phone that keeps a strip free over the title has it there, and then the controls under that title have none of their own. */
function roomBeside(row: HTMLElement) {
  const place = placeOf(row);
  const strip = stripOver(row, place);
  if (strip) return strip;
  const title = row.matches(".pa-tools") ? (row.previousElementSibling as HTMLElement | null) : null;
  if (title && stripOver(title, place)) return null;
  return row.matches(NO_ROW) ? roomWithin(row, place) : roomIn(row, place);
}

function find(all: [PartKind, string | HTMLElement[]][], off: ReadonlySet<Place>): Found[] {
  const onPhone = window.matchMedia(PHONE_QUERY).matches;
  const elements = all.map(([kind, where]) => [kind, (typeof where === "string" ? Array.from(document.querySelectorAll<HTMLElement>(where)) : where).filter((element) => !off.has(switchOf(kind, element)))] as const);
  const beside = elements.filter(([kind]) => BESIDE_TITLE.has(kind)).flatMap(([, rows]) => rows);
  const rooms = new Map(beside.map((row) => [row, roomBeside(row)]));
  const page = sitePageAt(location.pathname);
  const main = document.querySelector("main");
  const taken = new Set<Element>([...rooms.values()].flatMap((found) => found?.ground ?? []));
  return elements.flatMap(([kind, those]) =>
    those.map((element, index) => {
      const place = placeOf(element);
      const { width: w, height: h } = place;
      const r = Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, h / 2);
      const share = kind === "ring" ? shareOf(element) : 0;
      const fresh = kind === "medal" && element.closest('[data-phase="playing"]') !== null;
      const rows = kind === "parts" ? rowsOf(element, place) : [];
      const room = rooms.get(element)?.room ?? null;
      const row = kind === "lead" ? rowOf(element, place) : null;
      return { kind, element, page, index, share, fresh, rows, room, row, place, over: kind === "card" ? overCard(element) : "", isBlock: kind === "card" && element.closest(READ) !== null, isCalm: kind === "card" && !off.has("calm") && element.closest(CALM) !== null, margin: kind === "bar" && main && element.matches(AT_FOOT) ? marginsOf(main).right : null, roomOver: () => roomOver(element), isEmpty: emptiness(element, CONTROLS), isClearOver: (area: Area) => !taken.has(element) && !element.matches(TAKEN) && isClearOver(element, area), isBare: emptiness(element, `${CONTROLS}, ${DRAWN}`), box: { x: 0, y: 0, w: Math.round(w), h: Math.round(h), r } };
    // A card with the picture in it, or with a phone's strip on its edge, has nothing else on that edge. No part is there twice, as a card and as a place.
    }).filter(({ element, box }) => !(kind === "card" && rooms.get(element)) && !(onPhone && element.matches(UNDER_TABS)) && (box.w > 20 || kind === "mark" || kind === "key") && (box.h > 3 || kind === "rule" || kind === "strip") && element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && (!LAIN_ON.has(kind) || hasEdge(getComputedStyle(element)))),
  );
}

/** Today by the reader's calendar, `2026-12-25`. */
const dateToday = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => twoDigits(part)).join("-");
};
/** `days` are the festival's own, each a date or the end of one, which the admin's calendar marks, and the header's clock while it is that day. A part that is switched `off` is left out before it is measured. */
export function partsHere(admin: boolean, days: readonly string[], off: ReadonlySet<Place>): Found[] {
  const page = admin ? ADMIN_PARTS : PARTS;
  const own: [PartKind, string][] = [];
  if (admin && days.length) own.push(["day", `main .c-day:is(${days.map((day) => `[data-day$="${day}"]`).join()})`]);
  if (days.some((day) => dateToday().endsWith(day))) own.push(["date", ".hd-clock"]);
  const columns = Array.from(document.querySelectorAll(`main :is(${admin ? CALM : READ})`), (column) => {
    const blocks = framedBlocks(column);
    return !off.has("calm") && column.matches(CALM) ? onTop(blocks, placeOf) : blocks;
  });
  return find([...page, ["card", columns.flat()], ...TOOL_PARTS, ...HEADER_PARTS, ...own], off);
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

/** Anything thinner has no room for something on it. */
const THINNEST = 4;
const box = (element: Element | null, from: PagePlace): Box | null => {
  if (!element) return null;
  const at = placeOf(element);
  if (at.width < THINNEST) return null;
  return { x: at.left - from.left, y: at.top - from.top, w: at.width, h: at.height, r: Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, at.height / 2) };
};

/** Where Home's headline ends on the right: the words themselves, not the column they stand in. */
export function headlineEnd(main: Element): number {
  const headline = main.querySelector(".hm-intro h1");
  if (!headline) return 0;
  return rightOfWords(headline);
}

/** Under this width the page is a phone's. */
const PHONE = 720;
/**
 * Where the timeline's bars stand once they have grown. They grow the first time they are seen, and a box on the glass is another one in
 * every frame of that: the footer would be drawn afresh, and be bare for a moment, each time one of them is done.
 */
function grownBars(track: Element, from: PagePlace): Box[] {
  const { left, top, width } = placeOf(track);
  if (!width) return [];
  return Array.from(track.querySelectorAll(".ft2-bar"), (bar) => {
    const style = getComputedStyle(bar);
    const [x, y, w, h, r] = [style.left, style.top, style.width, style.height, style.borderTopLeftRadius].map(parseFloat);
    return { x: left - from.left + x, y: top - from.top + y, w, h, r: Math.min(r, h / 2) };
  }).filter(({ w }) => w >= THINNEST);
}

/** `null` where the footer is not shown, as on some of a phone's pages. */
export function measureFooter(footer: Element): Footer | null {
  const from = placeOf(footer);
  if (!from.width) return null;
  const track = footer.querySelector(".ft2-track");
  /** Several posts of one day stand on each other; the day is one bar. */
  const days = new Map<number, Box>();
  for (const bar of track ? grownBars(track, from) : []) {
    const day = days.get(Math.round(bar.x));
    const top = Math.min(bar.y, day?.y ?? Infinity);
    const bottom = Math.max(bar.y + bar.h, day ? day.y + day.h : 0);
    days.set(Math.round(bar.x), { ...bar, y: top, h: bottom - top });
  }
  const bars = [...days.values()];
  return { w: from.width, field: box(footer.querySelector(".ft2-nl"), from), bars, ground: Math.max(0, ...bars.map((bar) => bar.y + bar.h)), isLow: from.width < PHONE };
}

/** The strip Home keeps free for the scene on a phone, or `null` where the scene stands beside the headline. */
export function sceneStrip(main: Element): PagePlace | null {
  const strip = main.querySelector(".hp-scene");
  const at = strip && placeOf(strip);
  return at?.width ? at : null;
}

/** How far something drifting beside an article may reach out of the gap there. */
const OVERHANG = 14;
/** In a margin narrower than this nothing drifts, and in a wide one it keeps this near to the window's edge. */
const NARROWEST = 12;
const DRIFTS = 44;
export type PageAir = Air & {
  /** The columns something can drift in while Home's scene is out of sight. */
  columns: { x: number; w: number }[];
  /** Tells it that the page was scrolled. `clear` is asked about hundreds of flakes in each frame, so it does not look by itself. */
  follow: () => void;
};
/** What stands on that is as high as this. */
const ON_FOOT = 24;
/** The box a page's words are in, and the margins beside it. */
function marginsOf(main: Element) {
  const page = [...main.querySelectorAll(".ly-page, .php-page:not([data-side]), .hp")].find((each) => each.checkVisibility()) ?? main;
  const at = placeOf(page);
  const style = getComputedStyle(page);
  return { left: at.left + parseFloat(style.paddingLeft), right: windowSize().w - (at.left + at.width - parseFloat(style.paddingRight)) };
}
/** Finds the page's empty places: its margins, the gaps beside an article, and the ground behind Home's cards. */
export function measureAir(main: Element, home: boolean): PageAir {
  const { w, h } = windowSize();
  const { left, right } = marginsOf(main);
  const foot = [...document.querySelectorAll(AT_FOOT)].find((each) => each.checkVisibility());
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
  /** How far from the window's edge something may drift in a margin. */
  const reachOf = (margin: number) => Math.min(margin - 1, DRIFTS);
  const margins = [left < NARROWEST ? null : { from: 0, to: reachOf(left) }, right < NARROWEST ? null : { from: w - reachOf(right), to: w }];
  const air: PageAir = {
    page: sitePageAt(location.pathname),
    home,
    reading: gaps.length > 0,
    margins,
    sides: gaps.length ? gaps.map(([from, to]) => ({ from, to })) : margins,
    overScene: scroll < sceneEnds,
    // Nothing is drawn past a margin, where the words begin.
    columns: [[0, left - OVERHANG - 1], ...gaps, [w - right + OVERHANG + 1, w]].flatMap(([from, to]) => {
      const x = Math.max(0, Math.floor(from - OVERHANG));
      const ends = Math.min(w, Math.ceil(to + OVERHANG));
      return ends - x > OVERHANG ? [{ x, w: ends - x }] : [];
    }),
    follow: () => {
      scrolled = pageScroll();
      air.overScene = scrolled < sceneEnds;
    },
    w,
    h,
    ends: foot ? h - placeOf(foot).height - ON_FOOT : h,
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
