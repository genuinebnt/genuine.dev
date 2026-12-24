import { hasEdge, placeOf } from "./measure";

/** Smaller than this it is a chip, a button or a step's number, not a block. */
const BLOCK = { w: 120, h: 34 };
/** Text and drawings: a frame in one of them belongs to a word or a figure. */
const NOT_A_HOLDER = "h1, h2, h3, h4, h5, h6, dl, hr, pre, table, button, a, img, svg, math, script, style, .math-block";

/** The outermost elements with a frame under `holder`, in the order they are read. */
export function outermost<T extends { children: Iterable<T> }>(holder: T, isFramed: (element: T) => boolean, mayHold: (element: T) => boolean): T[] {
  return Array.from(holder.children).flatMap((element) => (isFramed(element) ? [element] : mayHold(element) ? outermost(element, isFramed, mayHold) : []));
}

const isBlock = (element: Element) => {
  const { width, height } = placeOf(element);
  if (width < BLOCK.w || height < BLOCK.h) return false;
  const style = getComputedStyle(element);
  // Code in a sentence has a colour of its own too, and may run over two lines.
  return style.display !== "inline" && hasEdge(style);
};
/** Blocks that follow each other more closely than this are one stack, as the cards of a list are on a phone. Two blocks an author wrote are further apart. */
const STACKED = 16;
type Place = { top: number; left: number; width: number; height: number };
/** What lies on top: of a stack only its first, and every one of a row. */
export const onTop = <T>(blocks: T[], placeOf: (block: T) => Place): T[] => {
  const places = blocks.map(placeOf);
  const isUnder = (low: Place, high: Place) => {
    const gap = low.top - high.top - high.height;
    return gap > -1 && gap < STACKED && low.left < high.left + high.width && high.left < low.left + low.width;
  };
  return blocks.filter((_, i) => !places.some((high) => isUnder(places[i], high)));
};
/** How far apart things stand in an article: hardly ever two on one screen. */
const APART = 900;
/** For blocks from the top of the page down, whether each is too close under one that has something standing on it. */
export const quietOnes = (tops: number[]): boolean[] => {
  let last = -Infinity;
  return tops.map((top) => {
    if (top - last < APART) return true;
    last = top;
    return false;
  });
};

/**
 * The blocks of an article that have a frame, whatever they are: a callout, code, a chart, each card of a row. Found by looking and not by
 * name, so a new kind of block wears what the others wear. What is framed inside a framed block is part of it. A quote or a drawing that
 * stands on the page without a frame has no edge for anything to lie on. A stack of cards wears it once, on top.
 */
export const framedBlocks = (article: Element) => onTop(outermost(article, isBlock, (element) => !element.matches(NOT_A_HOLDER)) as HTMLElement[], placeOf);
