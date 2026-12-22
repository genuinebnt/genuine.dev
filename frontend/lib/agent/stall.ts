import type { RunView } from "./reducer";

/** How long a run may say nothing before the screen stops claiming it is working (AGENT-PLAN §53, board "Alive, never stuck"). */
export const STALL_AFTER_MS = 30_000;

/**
 * How many whole seconds a run has been silent, or null when it is not stalled. A run waiting for the owner or for this
 * browser, or one the owner paused, is quiet on purpose, so only a run that is going and has sent nothing counts.
 */
export function silentSeconds(view: RunView, lastSignalAt: number, now: number): number | null {
  if (view.status !== "streaming" || view.pending.length > 0 || view.held) return null;
  const silent = now - lastSignalAt;
  return silent >= STALL_AFTER_MS ? Math.floor(silent / 1000) : null;
}

/** What the browser tab says while the run goes, or null when there is nothing to say. */
export function tabState(view: RunView, silent: number | null): string | null {
  if (view.status !== "streaming") return null;
  if (view.pending.length > 0) return "Needs you";
  return silent === null ? "Working" : "Stalled";
}
