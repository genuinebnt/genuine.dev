import type { Node } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";
import { proseWords } from "./checks";

/** The part of a document that is selected: its words of prose, and how long it takes to read ("25 sec", "2 min"). */
export type SelectedPart = { words: number; time: string };

// The renderer's own figures (`reading_time` in backend/crates/render/src/html.rs), so a part and the whole add up.
const SECONDS_PER_WORD = 60 / 200;
const SECONDS_PER_CODE_LINE = 2;
const LONGEST_LOOK_AT_A_LISTING = 90;

/** The look a reader takes at each listing from `from` to `to`. */
function codeSeconds(doc: Node, from: number, to: number): number {
  let seconds = 0;
  doc.nodesBetween(from, to, (node, at) => {
    if (node.type.name !== "codeBlock") return true;
    const start = at + 1;
    const lines = node.textContent.slice(Math.max(0, from - start), Math.max(0, to - start)).split("\n");
    seconds += Math.min(LONGEST_LOOK_AT_A_LISTING, lines.filter((line) => line.trim()).length * SECONDS_PER_CODE_LINE);
    return false;
  });
  return seconds;
}

/** Under a minute in steps of five seconds, then whole minutes. */
function readingTime(seconds: number): string {
  const rounded = Math.max(5, Math.round(seconds / 5) * 5);
  return rounded < 60 ? `${rounded} sec` : `${Math.round(seconds / 60)} min`;
}

export function selectedPart({ doc, selection }: Pick<EditorState, "doc" | "selection">, readingMinutes: number): SelectedPart | null {
  if (selection.empty) return null;
  let words = 0;
  let seconds = 0;
  for (const { $from, $to } of selection.ranges) {
    const inRange = proseWords(doc, $from.pos, $to.pos);
    words += inRange;
    seconds += inRange * SECONDS_PER_WORD + codeSeconds(doc, $from.pos, $to.pos);
  }
  if (words === 0) return null;
  // Everything selected is the whole, with what the blocks hold too.
  const all = words === proseWords(doc);
  return { words, time: readingTime(all ? readingMinutes * 60 : Math.min(seconds, readingMinutes * 60)) };
}
