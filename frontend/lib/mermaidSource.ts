/** The first line of a flowchart that runs across the page, with its direction as the part to replace. */
const ACROSS = /^(\s*(?:flowchart(?:-\w+)?|graph)\s+)(LR|RL)\b/m;

/**
 * The same flowchart drawn from top to bottom, for a column too narrow for a long row of boxes; null for a diagram that does not run
 * across. Only the diagram's own direction turns: a group that sets one keeps it.
 */
export function stackedFlowchart(source: string): string | null {
  return ACROSS.test(source) ? source.replace(ACROSS, "$1TB") : null;
}

/** The smallest text a phone shows, as `.fig-strip` draws it. */
const READABLE_PX = 11;

/** Whether a chart drawn wide enough for its smallest text to be read still fits the column; otherwise it scrolls. */
export function fitsColumn(chart: { width: number; text: number | null }, column: number): boolean {
  return chart.text === null || (chart.width * READABLE_PX) / chart.text <= column + 1;
}

/** The direction a flowchart or a state diagram runs in. Mermaid's own default is down. */
const RUNS = /^\s*(?:(?:flowchart(?:-\w+)?|graph)\s+|direction\s+)(TB|TD|BT|LR|RL)\b/m;

/** The direction `source` runs in. */
export const directionOf = (source: string): string => RUNS.exec(source)?.[1] ?? "TB";

type Box = { name: string; left: number; right: number; top: number; bottom: number };

/**
 * The box a reader starts at: the first in the direction the chart runs, and of several that start level the one furthest left. Groups
 * without a link between them are drawings of their own beside each other, and reading starts in the first of them. The order they are
 * written in does not say, because Mermaid draws groups in an order of its own.
 *
 * `links` are the ids Mermaid gives a flowchart's arrows: `L_from_to_0`.
 */
export function firstRead(boxes: readonly Box[], runs: string, links: readonly string[]): Box | undefined {
  const byLeft = (a: Box, b: Box) => a.left - b.left || a.top - b.top;
  const starts = linkedParts(boxes, links).map((part) => {
    if (runs === "LR") return part.toSorted(byLeft)[0];
    if (runs === "RL") return part.toSorted((a, b) => b.right - a.right || a.top - b.top)[0];
    const begins = (box: Box) => (runs === "BT" ? -box.bottom : box.top);
    const start = Math.min(...part.map(begins));
    // Boxes of one row are centred on it, so a taller one begins a little earlier.
    return part.filter((box) => begins(box) - start < (box.bottom - box.top) / 2).toSorted(byLeft)[0];
  });
  // Parts stand beside each other in a chart that runs down, and under each other in one that runs across.
  const across = runs === "LR" || runs === "RL";
  return starts.toSorted(across ? (a, b) => a.top - b.top : byLeft)[0];
}

/** The boxes that a chain of links joins, group by group; all of them together for a chart whose links do not name their ends. */
function linkedParts(boxes: readonly Box[], links: readonly string[]): Box[][] {
  const partOf = new Map(boxes.map((box) => [box, box]));
  let joined = false;
  for (const from of boxes) {
    for (const to of boxes) {
      if (from === to || !links.some((link) => link.startsWith(`L_${from.name}_${to.name}_`))) continue;
      joined = true;
      const [into, old] = [partOf.get(from)!, partOf.get(to)!];
      for (const [box, part] of partOf) if (part === old) partOf.set(box, into);
    }
  }
  if (!joined) return boxes.length > 0 ? [[...boxes]] : [];
  return [...new Set(partOf.values())].map((part) => boxes.filter((box) => partOf.get(box) === part));
}
