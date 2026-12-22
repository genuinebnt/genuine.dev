/** The words for a live post's pending changes (plan §39): what the doc bar says about the working copy. */
import type { DocStatus } from "../lifecycle";
import { ago, hasUnsavedChanges, type SaveState } from "./saveState";
import { splitBlocks } from "./merge3";
import { diffWords } from "./wordDiff";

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

/**
 * Whether saving now would show readers something they do not have yet: a live post with pending or unsaved changes. A save
 * already on its way, with nothing typed since, was asked about when it started.
 */
export function savingPublishes(status: DocStatus, pending: Pending | null, save: SaveState): boolean {
  if (status !== "published") return false;
  if (save.kind === "saving" && !save.editedSince) return false;
  return pending !== null || hasUnsavedChanges(save);
}

/** Blocks of `after` that `before` does not have: the paragraphs that are new or were rewritten. */
function newBlocks(before: string, after: string): number {
  const had = new Map<string, number>();
  for (const block of splitBlocks(before)) had.set(block, (had.get(block) ?? 0) + 1);
  return splitBlocks(after).filter((block) => {
    const left = had.get(block) ?? 0;
    if (left === 0) return true;
    had.set(block, left - 1);
    return false;
  }).length;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** What "Publish changes" would do to the live text, for the dialog: "3 paragraphs · +41 words · −12 words". */
export function describeChange(live: string, pending: string): string {
  const ops = diffWords(live, pending);
  const words = (kind: "ins" | "del") => ops.filter((op) => op.op === kind).reduce((total, op) => total + op.text.split(/\s+/).filter(Boolean).length, 0);
  const paragraphs = Math.max(newBlocks(live, pending), newBlocks(pending, live));
  if (paragraphs === 0) return "the same paragraphs in another order";
  const parts = [plural(paragraphs, "paragraph")];
  if (words("ins")) parts.push(`+${plural(words("ins"), "word")}`);
  if (words("del")) parts.push(`−${plural(words("del"), "word")}`);
  return parts.join(" · ");
}
