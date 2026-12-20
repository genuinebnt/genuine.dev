/**
 * A screen plays at most one "moment" at a time (M171): the finished-reading ring, the Home stats
 * count-up, the "break." glitch and the like. A moment asks before it starts and releases when it ends;
 * a moment that is refused simply does not play, it never queues up for later.
 */
let playing: string | null = null;

/** True when `id` may play now. Asking again for the moment that is already playing is allowed. */
export function claimMoment(id: string): boolean {
  if (playing !== null && playing !== id) return false;
  playing = id;
  return true;
}

export function releaseMoment(id: string): void {
  if (playing === id) playing = null;
}

/** Test seam: forget a moment left playing by a previous test. */
export function resetMoments(): void {
  playing = null;
}
