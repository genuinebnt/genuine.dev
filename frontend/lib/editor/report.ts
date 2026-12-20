import type { Check, CheckSeverity } from "./checks";

const RANK: Record<CheckSeverity, number> = { error: 0, warning: 1, note: 2 };

/** Worst first; within a severity the document's own order (a check about a block follows the block's position). */
export function reportOrder(checks: Check[]): Check[] {
  return [...checks].sort((a, b) => RANK[a.severity] - RANK[b.severity] || (a.pos ?? -1) - (b.pos ?? -1));
}

export function reportCounts(checks: Check[]): Record<CheckSeverity, number> {
  const counts: Record<CheckSeverity, number> = { error: 0, warning: 0, note: 0 };
  for (const check of checks) counts[check.severity] += 1;
  return counts;
}
