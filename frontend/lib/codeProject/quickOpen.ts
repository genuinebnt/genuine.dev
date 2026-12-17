import type { LineRange } from "./ranges";
import { parseRanges } from "./ranges";

/** `queue:23-28` → the name to look for and the lines to light. */
export function parseQuickQuery(query: string): { name: string; ranges: LineRange[] | null } {
  const at = query.lastIndexOf(":");
  if (at === -1) return { name: query.trim(), ranges: null };
  const ranges = parseRanges(query.slice(at + 1));
  // `queue:` while the reader is still typing the number is just the name.
  return ranges ? { name: query.slice(0, at).trim(), ranges } : { name: query.slice(0, at).trim(), ranges: null };
}

/**
 * A fuzzy score for `query` against `path`, or `null` when its letters do not appear in order.
 * Matches in the file's own name count for more than in a folder, runs of consecutive letters and
 * word starts count extra, and a shorter path wins a tie.
 */
export function fuzzyScore(path: string, query: string): { score: number; indices: number[] } | null {
  const needle = query.toLowerCase().replace(/\s+/g, "");
  if (needle === "") return { score: 0, indices: [] };
  const hay = path.toLowerCase();
  const nameStart = path.lastIndexOf("/") + 1;
  const indices: number[] = [];
  let score = 0;
  let from = 0;
  let previous = -2;
  for (const ch of needle) {
    const found = hay.indexOf(ch, from);
    if (found === -1) return null;
    indices.push(found);
    score += 1;
    if (found === previous + 1) score += 4;
    if (found >= nameStart) score += 3;
    const before = path[found - 1];
    if (found === 0 || before === "/" || before === "." || before === "_" || before === "-") score += 3;
    previous = found;
    from = found + 1;
  }
  return { score: score * 100 - path.length, indices };
}

export interface QuickItem {
  readonly path: string;
  readonly indices: readonly number[];
  readonly group: "Recent" | "Files";
}

/**
 * The files to show for `query`. With nothing typed: recently opened first, then the rest in
 * document order. With a query: by fuzzy score, files that steps point at winning a tie.
 */
export function rankFiles(
  paths: readonly string[],
  query: string,
  context: { recent: readonly string[]; stepFiles: ReadonlySet<string> },
): QuickItem[] {
  const needle = query.trim();
  if (needle === "") {
    const recent = context.recent.filter((p) => paths.includes(p));
    const rest = paths.filter((p) => !recent.includes(p));
    return [
      ...recent.map((path) => ({ path, indices: [], group: "Recent" as const })),
      ...rest.map((path) => ({ path, indices: [], group: "Files" as const })),
    ];
  }
  return paths
    .map((path, order) => ({ path, order, match: fuzzyScore(path, needle) }))
    .filter((x): x is { path: string; order: number; match: { score: number; indices: number[] } } => x.match !== null)
    .map((x) => ({ ...x, score: x.match.score + (context.stepFiles.has(x.path) ? 50 : 0) }))
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((x) => ({ path: x.path, indices: x.match.indices, group: "Files" as const }));
}
