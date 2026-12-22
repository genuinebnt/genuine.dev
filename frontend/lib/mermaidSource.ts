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
