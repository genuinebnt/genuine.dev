/** The words for a live post's pending changes (plan §39): what the doc bar says about the working copy. */
import { ago } from "./saveState";

/** Pending changes the server holds for a live post: when the last autosave of them landed (epoch milliseconds). */
export type Pending = { at: number };

/** The doc bar's words, e.g. "Pending changes · autosaved 12 s ago". */
export function describePending(pending: Pending, now: number): string {
  return `Pending changes · autosaved ${ago(now - pending.at)}`;
}

/** The pending state a post opens in: pending when the server's working copy was laid over it. */
export function pendingOnOpen(workingCopyAt: string | undefined): Pending | null {
  if (!workingCopyAt) return null;
  const at = Date.parse(workingCopyAt);
  return Number.isNaN(at) ? { at: Date.now() } : { at };
}
