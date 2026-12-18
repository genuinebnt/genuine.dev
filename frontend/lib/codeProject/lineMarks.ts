import type { LineRange } from "./ranges";
import { inRanges } from "./ranges";

export interface LineMarks {
  readonly highlight: readonly LineRange[];
  readonly ins: readonly LineRange[];
  readonly del: readonly LineRange[];
  /** The lines of the step being edited. */
  readonly lit: readonly LineRange[];
}

/** The class each line takes in the editor's overlay, the reader's own names (`hl`, `add`, `del`) plus `foc` for the picked step. */
export function lineClasses(line: number, marks: LineMarks): string {
  const classes: string[] = [];
  if (inRanges(line, marks.highlight)) classes.push("hl");
  if (inRanges(line, marks.ins)) classes.push("add");
  if (inRanges(line, marks.del)) classes.push("del");
  if (inRanges(line, marks.lit)) classes.push("foc");
  return classes.join(" ");
}

const escapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };

/** Plain text as HTML, for the moment the highlighted lines do not match the text being typed. */
export function escapeLine(text: string): string {
  return text.replace(/[&<>]/g, (character) => escapes[character]);
}
