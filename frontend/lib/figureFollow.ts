/**
 * On a phone a player's drawing is wider than its strip, so a step can happen out of view. This finds what a step changed and where
 * the strip has to be to show it. Pure geometry; `DocInteractive` reads the drawings and scrolls.
 */

/**
 * One shape or word of a drawing: what it looks like, how far across the drawing it reaches, how much it says about where the step
 * happens (`partWeight`), and how strongly it is drawn, to tell a part that lit up from one that went back to normal.
 */
export type Part = { look: string; left: number; right: number; weight: number; strength: number };

/** The colours a drawing uses for what is not the point of a step. */
const QUIET_INK = new Set(["none", "var(--line)", "var(--dim)"]);
/** A group drawn fainter than this stands in the background. */
const FAINT = 0.6;
/** An arrow or a box in colour is where the step happens; the words beside it only tell of it. */
const LIT_SHAPE = 3;
const WORDS = 1;

/** What a part weighs as `ink` (its stroke and its fill) and `opacity` draw it. What only went dim weighs nothing. */
export function partWeight(part: { words: boolean; ink: readonly string[]; opacity: number }): number {
  if (part.opacity < FAINT || part.ink.every((colour) => QUIET_INK.has(colour))) return 0;
  return part.words ? WORDS : LIT_SHAPE;
}

/** What `next` draws that `previous` did not, or draws more strongly; when it only takes things away, what is gone. */
export function changedParts(previous: readonly Part[], next: readonly Part[]): Part[] {
  const wasStronger = (part: Part) => previous.some((old) => old.left === part.left && old.right === part.right && old.strength > part.strength);
  const added = missingFrom(previous, next).filter((part) => !wasStronger(part));
  return added.length > 0 ? added : missingFrom(next, previous);
}

function missingFrom(known: readonly Part[], parts: readonly Part[]): Part[] {
  const left = new Map<string, number>();
  for (const { look } of known) left.set(look, (left.get(look) ?? 0) + 1);
  return parts.filter(({ look }) => {
    const count = left.get(look) ?? 0;
    if (count > 0) left.set(look, count - 1);
    return count === 0;
  });
}

/** Room kept beside a part, so it does not end under the strip's fade. */
const AIR_PX = 28;
/** The share of what a place shows that has to be out of view now: for less, moving what the reader looks at costs more than it shows. */
const WORTH_MOVING = 0.15;

/**
 * Where the strip goes to show the most of `changed`, by weight. It stays where it is unless another place shows clearly more
 * (`worthMoving`), and then takes the nearest one that shows the most.
 */
export function followTo(changed: readonly Part[], strip: { scroll: number; width: number; content: number }, worthMoving = WORTH_MOVING): number {
  const end = Math.max(0, strip.content - strip.width);
  const within = (scroll: number) => Math.min(end, Math.max(0, scroll));
  // A part wider than the strip counts by the share of it that is in view.
  const shown = (scroll: number) =>
    changed.reduce((sum, { left, right, weight }) => {
      const inView = Math.min(right, scroll + strip.width) - Math.max(left, scroll);
      return sum + weight * Math.max(0, inView / Math.max(1, right - left));
    }, 0);
  const places = changed.flatMap((part) => [within(part.left - AIR_PX), within(part.right + AIR_PX - strip.width)]);
  const most = Math.max(...places.map(shown));
  if (places.length === 0 || most - shown(strip.scroll) <= most * worthMoving) return strip.scroll;
  const away = (place: number) => Math.abs(place - strip.scroll);
  return places.filter((place) => most - shown(place) < 0.01).reduce((nearest, place) => (away(place) < away(nearest) ? place : nearest));
}

/** More stops than this are a tour of the drawing and no longer one step of it. */
const MOST_STOPS = 3;

/**
 * Where the strip goes, one place after the other, to show all that changed: only `followTo`'s place where that shows it, and
 * otherwise from the first changed part to the last, in the order they are read.
 */
export function stopsAlong(changed: readonly Part[], strip: { scroll: number; width: number; content: number }): number[] {
  const best = followTo(changed, strip);
  const telling = changed.filter(({ weight }) => weight > 0).sort((a, b) => a.left - b.left || a.right - b.right);
  if (telling.every(({ left, right }) => left >= best && right <= best + strip.width)) return [best];
  const end = Math.max(0, strip.content - strip.width);
  const stops: number[] = [];
  let seenTo = -Infinity;
  for (const { left, right } of telling) {
    if (right <= seenTo) continue;
    // One wider than the strip is seen in as many looks as it takes.
    for (let from = Math.max(left, seenTo); right > seenTo && stops.length < MOST_STOPS; from = seenTo) {
      const stop = Math.min(end, Math.max(0, from - AIR_PX));
      if (stop + strip.width <= seenTo) break;
      stops.push(stop);
      seenTo = stop + strip.width;
    }
  }
  return stops.length > 0 ? stops : [best];
}
