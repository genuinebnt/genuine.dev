/**
 * The "you finished it" moment at the end of a post (M72): which of its three phases the end of a post
 * is in, and which posts this device has already seen it play for.
 */

const SEEN_KEY = "finish-seen";
/** Enough to remember every post a reader finishes in a year or two without growing the store for ever. */
const SEEN_LIMIT = 400;

export type FinishPhase = "hidden" | "playing" | "done";

/**
 * The phase after the reader's position changed. A post that is not finished shows nothing. A finished one plays
 * once, when its end comes into view and this device has not seen the moment for it; a post seen before shows
 * the finished state still. Once playing or done, a phase never goes back, so scrolling up leaves it alone.
 */
export function nextFinishPhase(previous: FinishPhase, input: { finished: boolean; inView: boolean; seen: boolean; mayPlay: boolean }): FinishPhase {
  if (!input.finished) return previous;
  if (previous !== "hidden") return previous;
  if (input.seen) return "done";
  if (!input.inView) return "hidden";
  return input.mayPlay ? "playing" : "done";
}

function seenSlugs(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((slug): slug is string => typeof slug === "string") : [];
  } catch {
    return [];
  }
}

export function finishSeen(slug: string): boolean {
  return seenSlugs().includes(slug);
}

/** Remember that the moment played for `slug`, dropping the oldest entries past the limit. */
export function markFinishSeen(slug: string): void {
  const slugs = seenSlugs().filter((seen) => seen !== slug);
  slugs.push(slug);
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(slugs.slice(-SEEN_LIMIT)));
  } catch {
    // Private mode or a full store: the moment may play again next visit, which is harmless.
  }
}
