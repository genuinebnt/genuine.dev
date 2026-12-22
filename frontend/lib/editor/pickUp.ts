/**
 * "Pick up where I left off" (docs/AGENT-PLAN.md §68.2 N9, board A4): what a draft looks like to someone who left it days ago,
 * built from what is already in it with a fixed template. No model and no cost, so it works with the assistant off.
 */
import type { Node } from "@tiptap/pm/model";

const DAY = 86_400_000;

export type PickUp = {
  /** "3 days ago". */
  ago: string;
  /** The heading the cursor was last under, if it was under one. */
  where: string | null;
  /** The first few notes to self, as written after `TODO`. */
  notes: string[];
  noteCount: number;
  /** What the post's kind still needs, in the recipe's words. */
  missing: string[];
};

export const daysAway = (updatedAt: string, now: number): number => Math.floor((now - Date.parse(updatedAt)) / DAY);

const agoWords = (days: number): string => (days === 1 ? "yesterday" : `${days} days ago`);

/** What a line's `TODO` says, or `null` for a line that is not a note to self. */
export function noteToSelf(line: string): string | null {
  const note = /^\s*(?:[-*]\s+)?TODO\b(?:: you)?:?\s*(.*)$/i.exec(line);
  return note && (note[1].trim() || "TODO");
}

/** Notes to self: lines that start with `TODO`, outside code fences. */
export function notesToSelf(markdown: string): string[] {
  const found: string[] = [];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const note = fenced ? null : noteToSelf(line);
    if (note !== null) found.push(note);
  }
  return found;
}

/** The nearest heading above a position, so "you were in" can name a section. */
export function headingAt(doc: Node, pos: number): string | null {
  let heading: string | null = null;
  doc.descendants((node, at) => {
    if (at >= pos) return false;
    if (node.type.name === "heading") heading = node.textContent;
    return node.type.name === "doc";
  });
  return heading;
}

/** `null` when the draft was touched within a day, or is empty: there is nothing to welcome anyone back to. */
export function pickUp(input: { updatedAt: string; now: number; markdown: string; caretHeading: string | null; missing: string[] }): PickUp | null {
  const days = daysAway(input.updatedAt, input.now);
  if (!Number.isFinite(days) || days < 1 || input.markdown.trim() === "") return null;
  const notes = notesToSelf(input.markdown);
  return { ago: agoWords(days), where: input.caretHeading, notes: notes.slice(0, 2), noteCount: notes.length, missing: input.missing };
}
