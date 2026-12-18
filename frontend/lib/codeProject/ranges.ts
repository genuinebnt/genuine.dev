/** A run of lines, 1-based and inclusive. */
export type LineRange = readonly [from: number, to: number];

/**
 * `"4-7,12"` → `[[4, 7], [12, 12]]`. Strict, like the backend's `parse_ranges`: any part that is
 * not a positive, ordered range makes the whole spec invalid, so a typo never lights half a step.
 */
export function parseRanges(spec: string): LineRange[] | null {
  const ranges: LineRange[] = [];
  for (const raw of spec.split(",")) {
    const part = raw.trim();
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
    if (!match) return null;
    const from = Number(match[1]);
    const to = match[2] === undefined ? from : Number(match[2]);
    if (from === 0 || to < from) return null;
    ranges.push([from, to]);
  }
  return ranges.length > 0 ? ranges : null;
}

export function rangeLabel([from, to]: LineRange): string {
  return from === to ? String(from) : `${from}–${to}`;
}

export function rangesLabel(ranges: readonly LineRange[]): string {
  return ranges.map(rangeLabel).join(", ");
}

export function inRanges(line: number, ranges: readonly LineRange[]): boolean {
  return ranges.some(([from, to]) => line >= from && line <= to);
}

/** The ranges with lines `from` to `to` switched: all of them lit when any was dark, all of them dark when every one was lit. Neighbours merge. */
export function toggleLines(ranges: readonly LineRange[], from: number, to: number): LineRange[] {
  const lit = new Set<number>();
  for (const [a, b] of ranges) for (let line = a; line <= b; line++) lit.add(line);
  let allLit = true;
  for (let line = from; line <= to; line++) if (!lit.has(line)) allLit = false;
  for (let line = from; line <= to; line++) {
    if (allLit) lit.delete(line);
    else lit.add(line);
  }
  const out: [number, number][] = [];
  for (const line of [...lit].sort((x, y) => x - y)) {
    const last = out[out.length - 1];
    if (last && last[1] === line - 1) last[1] = line;
    else out.push([line, line]);
  }
  return out;
}
