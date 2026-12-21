/**
 * Pull to refresh on live lists (board 33, M344). Only the Analytics live feed, the Library list and the assistant Inbox use it:
 * the reader and Home never do, so a scroll up is never taken for a reload. This file is the arithmetic and the rules;
 * `hooks/usePullToRefresh.ts` listens for the touches.
 */

/** How far the mark can be pulled down, in px. */
export const PULL_MAX = 72;
/** The distance at which letting go refreshes. */
export const PULL_READY = 56;
/** Where the mark rests while the refresh runs. */
export const PULL_HOLD = 36;
/** The finger moves twice as far as the page does, so the pull feels like it has weight. */
const RESISTANCE = 0.5;

export type PullPhase = "idle" | "pulling" | "ready" | "refreshing" | "done" | "failed";

/** How far the page follows a finger that has moved `fingerDy` px down. */
export function pullDistance(fingerDy: number): number {
  return Math.min(PULL_MAX, Math.max(0, fingerDy) * RESISTANCE);
}

/** Pulling until the mark is far enough, then ready. */
export function phaseOfPull(distance: number): "pulling" | "ready" {
  return distance >= PULL_READY ? "ready" : "pulling";
}

/** A pull begins only from a touch screen, with the list at its top edge and nothing already refreshing. */
export function mayStartPull(state: { touch: boolean; atTop: boolean; enabled: boolean; phase: PullPhase }): boolean {
  return state.touch && state.atTop && state.enabled && (state.phase === "idle" || state.phase === "done" || state.phase === "failed");
}

/** Whether the nearest scrolling ancestor of `target`, up to `root`, is already scrolled down (then the finger is scrolling it, not pulling). */
export function scrolledBelowTop(target: Element | null, root: Element, scrollTopOf: (element: Element) => number = (element) => element.scrollTop, scrollsOf: (element: Element) => boolean = scrolls): boolean {
  for (let element = target; element && element !== root.parentElement; element = element.parentElement) {
    if (scrollsOf(element)) return scrollTopOf(element) > 0;
  }
  return false;
}

function scrolls(element: Element): boolean {
  const overflow = getComputedStyle(element).overflowY;
  return (overflow === "auto" || overflow === "scroll") && element.scrollHeight > element.clientHeight;
}
