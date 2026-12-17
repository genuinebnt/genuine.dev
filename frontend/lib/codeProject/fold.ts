/** A foldable block: lines `start + 1` to `end` hide, `start` stays and shows how many. 1-based. */
export interface FoldRegion {
  readonly start: number;
  readonly end: number;
}

const TAB_WIDTH = 4;

function indentOf(line: string): number {
  let width = 0;
  for (const ch of line) {
    if (ch === " ") width += 1;
    else if (ch === "\t") width += TAB_WIDTH;
    else break;
  }
  return width;
}

/**
 * Regions by indentation: a line opens one when the next non-blank line is indented deeper, and it
 * ends at the last line before the indent comes back. A closing `}` at the opener's indent stays
 * visible, so a folded function still reads `fn new() { ⋯ }`. Needs two hidden lines at least.
 */
export function foldRegions(text: string): FoldRegion[] {
  const lines = text.split("\n");
  const indents = lines.map((l) => (l.trim() === "" ? -1 : indentOf(l)));
  const regions: FoldRegion[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (indents[i] < 0) continue;
    let next = i + 1;
    while (next < lines.length && indents[next] < 0) next++;
    if (next >= lines.length || indents[next] <= indents[i]) continue;
    let end = next;
    for (let j = next; j < lines.length; j++) {
      if (indents[j] < 0) continue;
      if (indents[j] <= indents[i]) break;
      end = j;
    }
    if (end - i >= 2) regions.push({ start: i + 1, end: end + 1 });
  }
  return regions;
}

/** The lines hidden by the folds in `folded` (region start lines), nested folds included. */
export function hiddenLines(regions: readonly FoldRegion[], folded: readonly number[]): Set<number> {
  const hidden = new Set<number>();
  for (const region of regions) {
    if (!folded.includes(region.start)) continue;
    for (let line = region.start + 1; line <= region.end; line++) hidden.add(line);
  }
  return hidden;
}

/** The fold start lines left after unfolding everything that hides any of `lines`. */
export function unfoldFor(regions: readonly FoldRegion[], folded: readonly number[], lines: Iterable<number>): number[] {
  const wanted = [...lines];
  return folded.filter((start) => {
    const region = regions.find((r) => r.start === start);
    return !region || !wanted.some((line) => line > region.start && line <= region.end);
  });
}

/**
 * Which fold a key press acts on at `line`. To fold: the innermost open block that starts on the line,
 * else the innermost open block around it. To unfold: the closed block that starts on the line, else the
 * innermost closed one around it (what hides the line). `null` when there is nothing to do.
 */
export function foldTarget(
  regions: readonly FoldRegion[],
  folded: readonly number[],
  line: number,
  mode: "fold" | "unfold",
): number | null {
  const wantClosed = mode === "unfold";
  const candidates = regions.filter((r) => folded.includes(r.start) === wantClosed);
  const starting = candidates.find((r) => r.start === line);
  if (starting) return starting.start;
  const around = candidates.filter((r) => line > r.start && line <= r.end);
  // The innermost is the one that starts latest.
  return around.length === 0 ? null : around.reduce((a, b) => (b.start > a.start ? b : a)).start;
}
