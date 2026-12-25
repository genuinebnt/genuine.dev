import type { Room } from "./costume";
import { CONTROLS, contentsOf, hasEdge, placeOf, windowSize, zoom, type PagePlace } from "./measure";

/** Space kept clear beside words, and beside a control, whose own edge already keeps a distance. */
const BESIDE_WORDS = 22;
const BESIDE_CONTROL = 6;
/** A scene beside a title keeps together: on a wide row it takes this much of the room, at the end of it, as Home's does. */
const TOGETHER = 540;
/** Narrower than this is no room for a place. */
const ENOUGH = 280;
/** Titles with a row of controls between them and the first card. */
const OVER_CONTROLS = ".xt-head";
/** Narrower than this it is a control or a mark, and nothing stands on it. */
const CARD_WIDE = 140;
/** Cards whose tops differ by less are one row. */
const LEVEL = 2;

export const rightOfWords = (element: Element) => {
  const words = document.createRange();
  words.selectNodeContents(element);
  return words.getBoundingClientRect().right / zoom();
};

type Stretch = { from: number; to: number };
type Card = { element: Element; place: PagePlace };
const over = ({ left, width }: PagePlace, { from, to }: Stretch) => left < to && left + width > from;

/** What follows an element on the page, in what holds it. */
function* following(element: Element) {
  for (let next = element.nextElementSibling; next; next = next.nextElementSibling) yield next;
}
/** The cards that lie under a stretch, each where its own edge begins. What is in a card is not asked. */
function cardsUnder(element: Element, stretch: Stretch): Card[] {
  const at = placeOf(element);
  if (!at.height || !over(at, stretch) || element.matches(CONTROLS)) return [];
  if (at.width >= CARD_WIDE && hasEdge(getComputedStyle(element))) return [{ element, place: at }];
  return Array.from(element.children).flatMap((child) => cardsUnder(child, stretch));
}
/** Where the words and controls are that come before a height, in the window. */
function wordsAbove(element: Element, height: number): PagePlace[] {
  const at = placeOf(element);
  if (!at.height || at.top >= height) return [];
  if (element.matches(CONTROLS)) return [at];
  if (at.top + at.height > height + LEVEL && element.children.length) return Array.from(element.children).flatMap((child) => wordsAbove(child, height));
  return contentsOf(element, CONTROLS, NO_LIMIT).map(({ x, y, w, h }) => ({ left: x, top: y, width: w, height: h }));
}
/** What is left of a stretch beside something that stands in it: the longer side. */
const beside = (stretch: Stretch, place: PagePlace, margin: number): Stretch => {
  if (!over(place, stretch)) return stretch;
  const [before, after] = [place.left - margin, place.left + place.width + margin];
  return before - stretch.from > stretch.to - after ? { from: stretch.from, to: before } : { from: after, to: stretch.to };
};

type Found = { room: Room; ground: Element[] };
const NO_LIMIT = { left: 0, top: 0, width: 0, height: 0 };
/** The room in a page's large card, or on a page whose title has no row of its own: right of the words, on the first box under them, or on the card's foot. */
export function roomWithin(card: HTMLElement, { left, top, width }: PagePlace): Found | null {
  const style = getComputedStyle(card);
  const all = { from: left + width / 2, to: left + width - parseFloat(style.paddingRight) };
  const words: PagePlace[] = [];
  for (const child of card.children) {
    const cards = cardsUnder(child, all);
    if (cards.length) {
      const card = Math.min(...cards.map((one) => one.place.top));
      // Buttons beside the box, a little higher than it, are on its floor and not over it.
      const [level, over] = [true, false].map((isLevel) => wordsAbove(child, card).filter((one) => one.top + one.height > card === isLevel));
      const floor = Math.min(card, ...level.map((one) => one.top));
      words.push(...over);
      const from = Math.max(...words.map((one) => one.left + one.width)) + BESIDE_WORDS;
      const w = Math.round(all.to - from);
      const high = Math.round(floor - top);
      return { room: { x: Math.round(from - left), w, floor: high, tall: high - (hasEdge(style) ? BESIDE_CONTROL : 0), free: w, isDeep: true }, ground: cards.filter((one) => one.place.top - card < LEVEL).map(({ element }) => element) };
    }
    words.push(...contentsOf(child, CONTROLS, NO_LIMIT).map(({ x, y, w, h }) => ({ left: x, top: y, width: w, height: h })));
  }
  return null;
}
/** The strip a phone's page keeps free over its title (`--strip-over` in the stylesheet), from one edge of the screen to the other. */
export function stripOver(row: HTMLElement, { left }: PagePlace): Found | null {
  const high = parseFloat(getComputedStyle(row).getPropertyValue("--strip-over")) || 0;
  if (!high) return null;
  const w = Math.round(windowSize().w);
  return { room: { x: Math.round(-left), w, floor: 0, tall: high, free: w, isStrip: true }, ground: [] };
}

/**
 * The room for a scene in the row of a page's title, between the title and whatever else the row holds, or between the two controls of a
 * phone's filter row. It stands on the nearest card under the row, and ends where words come between the two; where controls leave too little
 * of that, it stands on them. `ground` is that card, and those level with it. There is no room where the row has broken into lines.
 */
export function roomIn(row: HTMLElement, { left, top, width, height }: PagePlace): Found | null {
  const [first, ...others] = Array.from(row.children).filter((child) => child.getBoundingClientRect().height > 0);
  if (!first) return null;
  const controls = row.matches(".pa-tools");
  const margin = controls ? BESIDE_CONTROL : BESIDE_WORDS;
  const start = placeOf(first);
  const places = others.map(placeOf);
  if (places.some((place) => place.top >= start.top + start.height)) return null;
  let free: Stretch = { from: (controls ? start.left + start.width : rightOfWords(first)) + margin, to: left + width - margin };
  for (const place of places) free = beside(free, place, margin);
  const below = [...following(row)];
  const cards = below.flatMap((element) => cardsUnder(element, free));
  const under = below[0] ? placeOf(below[0]).top : top + height;
  let floor = cards.length ? Math.min(...cards.map((card) => card.place.top)) : under;
  let ground = cards.filter((card) => card.place.top - floor < LEVEL);
  const overControls = free;
  // A card that is narrower than the row carries the whole scene.
  if (ground.length) free = { from: free.from, to: Math.min(free.to, Math.max(...ground.map(({ place }) => place.left + place.width)) - margin) };
  for (const words of below.flatMap((element) => wordsAbove(element, floor))) free = beside(free, words, margin);
  if (free.to - free.from < ENOUGH && row.matches(OVER_CONTROLS)) [free, floor, ground] = [overControls, under, []];
  const all = free.to - free.from;
  const w = Math.min(all, TOGETHER);
  return {
    room: { x: Math.round(free.to - w - left), w: Math.round(w), floor: Math.round(floor - top), tall: Math.round(floor - top), free: Math.round(all) },
    ground: ground.map(({ element }) => element),
  };
}
