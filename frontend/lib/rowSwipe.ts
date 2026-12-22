/** A row dragged sideways to act on it: its decisions, apart from the DOM. `components/ui/SwipeRow.tsx` moves the row. */

/** How far a finger goes before it is known to scroll the page or to drag the row. */
const DECIDE_PX = 8;
/** Letting go past this share of the row's width does what its label says. */
const COMMIT_SHARE = 1 / 3;
/** How much of the finger's way a row goes where there is nothing to do: it gives a little, then holds. */
const RESIST = 0.12;

export type SwipeSide = "start" | "end";

/** What a drag that just began is: `null` while it is too short to tell. */
export function swipeAxis(dx: number, dy: number): "sideways" | "page" | null {
  if (Math.hypot(dx, dy) < DECIDE_PX) return null;
  return Math.abs(dx) > Math.abs(dy) * 1.5 ? "sideways" : "page";
}

/** The side a drag uncovers: moving the row towards the end shows what waits at its start. */
export function uncovered(dx: number): SwipeSide {
  return dx > 0 ? "start" : "end";
}

/** Where the row stands for a finger that went `dx`, with an action on that side or not. */
export function rowOffset(dx: number, acts: boolean): number {
  return acts ? dx : dx * RESIST;
}

export function commits(dx: number, width: number, acts: boolean): boolean {
  return acts && Math.abs(dx) >= width * COMMIT_SHARE;
}
