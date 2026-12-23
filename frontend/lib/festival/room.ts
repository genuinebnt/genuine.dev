import { CONTROLS, contentsOf, hasEdge, placeOf, zoom, type PagePlace } from "./measure";

/** Space kept clear beside words, and beside a control, whose own edge already keeps a distance. */
const BESIDE_WORDS = 22;
const BESIDE_CONTROL = 6;
/** A scene beside a title keeps together: on a wide row it takes this much of the room, at the end of it, as Home's does. */
const TOGETHER = 540;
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
  if (at.top + at.height > height + LEVEL && element.children.length) return Array.from(element.children).flatMap((child) => wordsAbove(child, height));
  return contentsOf(element, CONTROLS, { left: 0, top: 0, width: 0, height: 0 }).map(({ x, y, w, h }) => ({ left: x, top: y, width: w, height: h }));
}
/** What is left of a stretch beside something that stands in it: the longer side. */
const beside = (stretch: Stretch, place: PagePlace, margin: number): Stretch => {
  if (!over(place, stretch)) return stretch;
  const [before, after] = [place.left - margin, place.left + place.width + margin];
  return before - stretch.from > stretch.to - after ? { from: stretch.from, to: before } : { from: after, to: stretch.to };
};

/**
 * The room for a scene in the row of a page's title, between the title and whatever else the row holds, or between the two controls of a
 * phone's filter row. It stands on the nearest card under the row, and ends where words come between the two. `ground` is that card, and
 * those level with it. There is no room where the row has broken into lines.
 */
export function roomIn(row: HTMLElement, { left, top, width, height }: PagePlace) {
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
  const floor = cards.length ? Math.min(...cards.map((card) => card.place.top)) : under;
  const ground = cards.filter((card) => card.place.top - floor < LEVEL);
  // A card that is narrower than the row carries the whole scene.
  if (ground.length) free.to = Math.min(free.to, Math.max(...ground.map(({ place }) => place.left + place.width)) - margin);
  for (const words of below.flatMap((element) => wordsAbove(element, floor))) free = beside(free, words, margin);
  const all = free.to - free.from;
  const w = Math.min(all, TOGETHER);
  return {
    room: { x: Math.round(free.to - w - left), w: Math.round(w), floor: Math.round(floor - top), tall: Math.round(floor - top), free: Math.round(all) },
    ground: ground.map(({ element }) => element),
  };
}
