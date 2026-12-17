import type { LineRange } from "./ranges";

/** The lines of a file as the page counts them: an empty file is one empty line. */
export function splitLines(code: string): string[] {
  return code.split("\n");
}

export function lineCount(code: string): number {
  return splitLines(code).length;
}

/** What changed between two versions of a file, found as the lines between their common head and tail. */
export interface EditRegion {
  /** Unchanged lines at the top. */
  readonly head: number;
  /** Lines of the old text replaced (0 for a pure insertion). */
  readonly removed: number;
  /** Lines of the new text in their place (0 for a pure deletion). */
  readonly added: number;
}

/** `null` when the two texts are the same. */
export function diffRegion(before: string, after: string): EditRegion | null {
  if (before === after) return null;
  const a = splitLines(before);
  const b = splitLines(after);
  const shortest = Math.min(a.length, b.length);
  let head = 0;
  while (head < shortest && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < shortest - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  return { head, removed: a.length - head - tail, added: b.length - head - tail };
}

/**
 * A step's lines after the file was edited, so a step keeps pointing at the same code when lines are
 * inserted or deleted above or inside it. A range whose lines are all gone is dropped and counted in
 * `lost` (the caller says so, nothing disappears silently).
 */
export function followEdit(
  ranges: readonly LineRange[],
  region: EditRegion,
): { ranges: LineRange[]; lost: number } {
  const { head, removed, added } = region;
  const delta = added - removed;
  const oldEnd = head + removed; // last replaced line of the old text
  const out: LineRange[] = [];
  let lost = 0;
  for (const [from, to] of ranges) {
    let start = from;
    let end = to;
    if (from > oldEnd) start = from + delta;
    else if (from > head) start = added === 0 ? head + 1 : Math.min(from, head + added);
    if (to > oldEnd) end = to + delta;
    else if (to > head) end = added === 0 ? head : Math.min(to, head + added);
    if (start > end || end < 1) lost++;
    else out.push([Math.max(1, start), end]);
  }
  return { ranges: out, lost };
}
