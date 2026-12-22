import { READING_TARGET_ID } from "./scrollProgress";

/** How long a slow page is waited for. */
const WAIT_MS = 10_000;
/** How long the place is held after arriving: charts, code projects and fonts still change the height of what is above it. */
export const HOLD_MS = 1500;
/** A page that has not moved for this long is not on its way any more. */
const REST_MS = 120;
/** What says that the reader has taken over. */
export const READER_MOVES = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

let leave = () => {};

/**
 * Brings the heading `id` under the site's header and holds it there for a moment, until the reader moves. A smooth scroll already on its
 * way there is left to finish: something that grows meanwhile makes it stop short, and then the rest is made up. Returns what stops it.
 *
 * It is needed on arrival too. The browser looks for the heading once, as the page loads, and an article that streams in behind its
 * skeleton is shown only after that, so the reader was left at the top.
 */
export function arriveAt(id: string): () => void {
  leave();
  let frame = 0;
  let deadline = performance.now() + WAIT_MS;
  let arrived = false;
  let top = window.scrollY;
  let movedAt = performance.now();
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const moves of READER_MOVES) window.removeEventListener(moves, stop);
  };
  const tick = () => {
    // Back to another heading of the page: the browser takes the reader there.
    if (headingOf(window.location.hash) !== id) return stop();
    const now = performance.now();
    if (window.scrollY !== top) [top, movedAt] = [window.scrollY, now];
    const place = placeNamed(id);
    if (place?.checkVisibility() && now - movedAt > REST_MS) {
      if (!arrived) deadline = now + HOLD_MS;
      arrived = true;
      place.scrollIntoView({ block: "start", behavior: "instant" });
      top = window.scrollY;
    }
    if (now < deadline) frame = requestAnimationFrame(tick);
    else stop();
  };
  for (const moves of READER_MOVES) window.addEventListener(moves, stop, { passive: true });
  frame = requestAnimationFrame(tick);
  leave = stop;
  return stop;
}

/** The id that a link's `#heading` names. */
export const headingOf = (hash: string): string => decodeURIComponent(hash.slice(1));

/** The id sits on an empty anchor inside the heading; the heading is what clears the site's header (`scroll-margin`). */
function placeNamed(id: string): HTMLElement | null {
  const anchor = document.getElementById(READING_TARGET_ID)?.querySelector<HTMLElement>(`#${CSS.escape(id)}`) ?? null;
  return anchor?.closest<HTMLElement>("h1, h2, h3, h4, h5, h6") ?? anchor;
}
