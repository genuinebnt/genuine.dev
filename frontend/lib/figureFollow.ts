/**
 * On a phone a player's drawing is wider than its strip, so a step can happen out of view. This finds what a step changed and where
 * the strip has to be to show it. Pure geometry; `DocInteractive` reads the drawings and scrolls.
 */

/** One shape or word of a drawing: what it looks like, and how far across the drawing it reaches. */
export type Part = { look: string; left: number; right: number };

/** What `next` draws that `previous` did not; when it only takes things away, what is gone. */
export function changedParts(previous: readonly Part[], next: readonly Part[]): Part[] {
  const added = missingFrom(previous, next);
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

/**
 * Where the strip goes to show the most of `changed`. It stays where it is unless another place shows more, and then takes the
 * nearest one that does.
 */
export function followTo(changed: readonly Part[], strip: { scroll: number; width: number; content: number }): number {
  const end = Math.max(0, strip.content - strip.width);
  const within = (scroll: number) => Math.min(end, Math.max(0, scroll));
  const shown = (scroll: number) => changed.filter((part) => part.left >= scroll && part.right <= scroll + strip.width).length;
  const places = changed.flatMap((part) => [within(part.left - AIR_PX), within(part.right + AIR_PX - strip.width)]);
  let best = strip.scroll;
  let most = shown(best);
  // Nearest first, so of two places that show as much the shorter way wins.
  for (const place of places.sort((a, b) => Math.abs(a - strip.scroll) - Math.abs(b - strip.scroll))) {
    const count = shown(place);
    if (count > most) [best, most] = [place, count];
  }
  return best;
}
