/**
 * Scroll memory: pressing Back returns to where the reader was on a page, even when the page
 * fills in after it loads (lists fetched in the browser), which the router's own restoration
 * misses. Pure helpers here; `ScrollMemory` wires them to the window.
 */

import { HOLD_MS, READER_MOVES } from "./arriveAt";
import { scrollPlaceAt } from "./scrollProgress";

const KEY = "folio:scroll-places";
const KEEP = 40;
/** How long to wait for a page tall enough to scroll to the remembered spot before giving up. */
export const RESTORE_GIVE_UP_MS = 2000;
/** An article that streams in behind its skeleton is waited for longer: short of it there is nothing to go to. */
export const ARTICLE_GIVE_UP_MS = 10_000;

/**
 * Where a reader was: how far down the page, and in an article also which block of its text was at the top of the window and how much
 * of it had gone past. An article comes back shorter than it was left, before its charts are drawn, so the distance alone lands
 * further on in the text. `share` is all that is known of a reading place kept before its block was: how much of the article was read.
 */
export type Place = { y: number; mark?: { block: number; of: number; into: number }; share?: number };
export type ScrollPositions = Record<string, Place>;

const blocksOfText = (): HTMLCollection | undefined => document.querySelector("#reading-target .px-body")?.children;

/** The last of `count` blocks, laid out one under the other, that starts at or above the top of the window; -1 above the first. */
export function blockAtTop(count: number, topOf: (block: number) => number): number {
  let [from, to] = [0, count];
  while (from < to) {
    const middle = (from + to) >> 1;
    if (topOf(middle) <= 0) from = middle + 1;
    else to = middle;
  }
  return from - 1;
}

export function currentPlace(): Place {
  const y = Math.round(window.scrollY);
  const blocks = blocksOfText();
  const topOf = (block: number) => blocks?.item(block)?.getBoundingClientRect().top ?? 0;
  const block = blockAtTop(blocks?.length ?? 0, topOf);
  return blocks && block >= 0 ? { y, mark: { block, of: blocks.length, into: Math.round(-topOf(block)) } } : { y };
}

/**
 * What the reader is looking at: the first block that begins in the upper half of the window, or the one that fills it. For a change
 * that lays the text out anew, where a paragraph cut by the edge of the window would come back cut at another word.
 */
export function readersPlace(): Place {
  const blocks = blocksOfText();
  const top = blocks && blockAtTop(blocks.length, (block) => blocks[block].getBoundingClientRect().top);
  const next = top === undefined ? null : blocks?.item(top + 1);
  const at = next?.getBoundingClientRect().top;
  if (!blocks || top === undefined || at === undefined || at > window.innerHeight / 2) return currentPlace();
  return { y: Math.round(window.scrollY), mark: { block: top + 1, of: blocks.length, into: Math.round(-at) } };
}

/** The id of the heading over the block a place names, in the article that is open. */
export function headingOver({ mark }: Place): string | null {
  const blocks = blocksOfText();
  if (!mark || blocks?.length !== mark.of) return null;
  for (let block = mark.block; block >= 0; block--) if (blocks[block].matches("h2, h3")) return blocks[block].id || (blocks[block].querySelector("[id]")?.id ?? null);
  return null;
}

/** The offset `place` has on the page as it is laid out now, or null while its article is not there yet. */
export function offsetOf({ y, mark, share }: Place): number | null {
  const blocks = blocksOfText();
  // It streams in hidden, and hidden text is at no offset.
  if ((mark || share !== undefined) && !blocks?.item(0)?.checkVisibility()) return null;
  if (share !== undefined && (!mark || blocks?.length !== mark.of)) return Math.round(scrollPlaceAt(share) ?? 0);
  const block = mark && blocks?.length === mark.of ? blocks.item(mark.block) : null;
  if (!mark || !block) return y;
  const { top, height } = block.getBoundingClientRect();
  // Past the end of the text the distance goes on from its last block; anywhere else a block that is still short is not run past.
  const into = mark.block === mark.of - 1 ? mark.into : Math.min(mark.into, height);
  return Math.round(window.scrollY + top + into);
}

export function readScrollPositions(): ScrollPositions {
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as unknown;
    return stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as ScrollPositions) : {};
  } catch {
    return {};
  }
}

/** `url` with the place recorded last, dropping the oldest entries past the limit. */
export function withScrollPosition(positions: ScrollPositions, url: string, place: Place): ScrollPositions {
  const { [url]: _replaced, ...others } = positions;
  return Object.fromEntries([...Object.entries(others), [url, place]].slice(-KEEP));
}

export function rememberScrollPosition(url: string, place: Place): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(withScrollPosition(readScrollPositions(), url, place)));
  } catch {
    // Storage blocked: Back falls back to the router's own restoration.
  }
}

/**
 * `ScrollMemory` puts the reader back when they return to the page they are leaving. The browser has a memory of its own, kept with
 * each history entry: it glides to its own offset, or to the heading the address names, away from the place that was just restored.
 * An entry takes the setting only while it is the one showing, so by the time Back is pressed it is too late.
 */
export function leaveRestoringToUs(): void {
  window.history.scrollRestoration = "manual";
}

/**
 * Gives the page now showing the browser's restoring back, for a reload and for Back between two headings of it. After Back that waits
 * until the browser has looked for the heading in the address, which it does once the page has been drawn. Returns how to call it off.
 */
export function letTheBrowserRestore(cameBack: boolean): () => void {
  const timer = window.setTimeout(() => (window.history.scrollRestoration = "auto"), cameBack ? 2 * RESTORE_GIVE_UP_MS : 0);
  return () => window.clearTimeout(timer);
}

export type RestoreStep = { scrollTo: number | null; done: boolean };

/**
 * One tick of restoring: scroll once the page is tall enough to reach `target`, or as far as it
 * goes when waiting longer has stopped being worth it. `target` is null while there is no telling yet. `reachable` is the furthest offset now.
 */
export function restoreStep(target: number | null, reachable: number, elapsedMs: number): RestoreStep {
  if (target === null) return { scrollTo: null, done: elapsedMs >= ARTICLE_GIVE_UP_MS };
  if (reachable >= target) return { scrollTo: target, done: true };
  return elapsedMs >= RESTORE_GIVE_UP_MS ? { scrollTo: reachable, done: true } : { scrollTo: null, done: false };
}

/**
 * Brings the page to `place` as soon as it is there to go to, and holds it there while what is above it still changes its height,
 * until the reader moves. Returns what stops it.
 */
export function holdPlace(place: Place): () => void {
  const started = performance.now();
  const { hash } = window.location;
  let heldUntil = Infinity;
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const moves of READER_MOVES) window.removeEventListener(moves, stop);
  };
  const tick = () => {
    if (window.location.hash !== hash || performance.now() > heldUntil) return stop();
    const reachable = document.documentElement.scrollHeight - window.innerHeight;
    const step = restoreStep(offsetOf(place), reachable, performance.now() - started);
    if (step.scrollTo !== null && Math.abs(step.scrollTo - window.scrollY) > 1) window.scrollTo({ top: step.scrollTo, behavior: "instant" });
    if (step.done) heldUntil = Math.min(heldUntil, performance.now() + HOLD_MS);
    frame = requestAnimationFrame(tick);
  };
  for (const moves of READER_MOVES) window.addEventListener(moves, stop, { passive: true });
  tick();
  return stop;
}
