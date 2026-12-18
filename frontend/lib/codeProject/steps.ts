import { nextStepId, type ProjectCommand } from "./commands";
import type { Cursor } from "./cursor";
import { fileLineCount, findFile, type CodeProject } from "./model";

/** The sentence a new step starts with, for the writer to replace. */
export const NEW_STEP_TEXT = "Describe what happens here.";

/**
 * "Step from lines": a step at the end of the walkthrough that points at the lines the cursor or selection
 * covers in `path`, cut to the file. `null` when the file is not in the project.
 */
export function stepFromLines(project: CodeProject, path: string, cursor: Pick<Cursor, "fromLine" | "toLine">, text = NEW_STEP_TEXT): ProjectCommand | null {
  const file = findFile(project, path);
  if (!file) return null;
  const total = fileLineCount(file);
  const from = Math.min(Math.max(cursor.fromLine, 1), total);
  const to = Math.min(Math.max(cursor.toLine, from), total);
  return { type: "addStep", id: nextStepId(project.steps), file: path, ranges: [[from, to]], text };
}

/**
 * The id a step has after the block is written and read back. The Markdown holds no ids, so they are
 * `s1`, `s2`… by position every time; an edit that moves a step names where it lands.
 */
export function stepIdAt(index: number): string {
  return `s${index + 1}`;
}

/** Where the step at `picked` is after the step at `from` moves to `to`. */
export function indexAfterMove(picked: number, from: number, to: number): number {
  if (picked === from) return to;
  if (from < picked && picked <= to) return picked - 1;
  if (to <= picked && picked < from) return picked + 1;
  return picked;
}
