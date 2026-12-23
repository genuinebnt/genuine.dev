/** An article as stretches of one line, for the bar a phone reads it with. Places are shares (0–1) of the whole. */

export type ScrubSection = { readonly name: string; readonly from: number; readonly to: number };

/**
 * The stretches between an article's headings: its sections, or its subsections when it has only those. What stands before the first
 * heading is the introduction. A heading that starts where the last one did, or past the end, has no stretch of its own.
 */
export function scrubSections(headings: readonly { name: string; level: number; at: number }[]): ScrubSection[] {
  const top = Math.min(...headings.map((heading) => heading.level));
  const starts = [{ name: "Introduction", at: 0 }];
  for (const { name, level, at } of headings) {
    if (level !== top || at >= 1) continue;
    if (at <= starts[starts.length - 1].at) {
      // Nothing is read before it, so the stretch is its own.
      if (starts.length === 1) starts[0] = { name, at: 0 };
      continue;
    }
    starts.push({ name, at });
  }
  return starts.map(({ name, at }, index) => ({ name, from: at, to: starts[index + 1]?.at ?? 1 }));
}

/** The stretch that `share` lies in. */
export function sectionAt(sections: readonly ScrubSection[], share: number): number {
  const at = sections.findLastIndex((section) => share >= section.from - 0.001);
  return Math.max(0, at);
}
