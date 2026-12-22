/** The first line of a flowchart that runs across the page, with its direction as the part to replace. */
const ACROSS = /^(\s*(?:flowchart(?:-\w+)?|graph)\s+)(LR|RL)\b/m;

/**
 * The same flowchart drawn from top to bottom, for a column too narrow for a long row of boxes; null for a diagram that does not run
 * across. Only the diagram's own direction turns: a group that sets one keeps it.
 */
export function stackedFlowchart(source: string): string | null {
  return ACROSS.test(source) ? source.replace(ACROSS, "$1TB") : null;
}
