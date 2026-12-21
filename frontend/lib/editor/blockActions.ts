/**
 * What the tooltip offers over a selected image, table or directive block (AGENT-PLAN §64.1 S5 to S7), as plain data
 * and pure functions, so the choices and the table sort are tested without an editor.
 */
import type { SelectionKind } from "./selectionActions";
import { CALLOUT_VARIANTS } from "./schema";

/** The board's button labels for each non-text kind, in the order they are drawn ("Editor · select anything"). */
export const BLOCK_ACTION_LABELS: Record<Exclude<SelectionKind, "text" | "code">, string[]> = {
  image: ["Alt text", "Caption", "Describe for a screen reader"],
  table: ["Summarise", "Add a column", "Sort", "Turn into"],
  directive: ["Change variant", "Turn into", "Fix its arguments"],
};

/** Alt text is one sentence; the screen-reader description may run to a short paragraph. */
export const ALT_INSTRUCTION = "Write alt text for this image: one sentence saying what it shows, for someone using a screen reader. Answer with the alt text only.";
export const DESCRIBE_INSTRUCTION =
  "Describe this image for someone using a screen reader: two or three short sentences, what it shows and what a reader of the surrounding text should take from it. No 'image of'. Answer with the description only.";
export const CAPTION_INSTRUCTION =
  "Write a caption for this image: one short line in italics (wrapped in single asterisks) that says what the reader should notice, not what the picture shows. Answer with the caption only.";

/** What "Add a column" asks: the whole table back with one more column, every existing cell kept. */
export function addColumnInstruction(description: string): string {
  return `Add a column to this table: ${description.trim()}. Keep every existing cell exactly as it is and add one cell per row. Answer with the whole table as Markdown, nothing else.`;
}

/** The variants a directive block can switch between without asking a model; empty for blocks that have none. */
export function variantsOf(nodeName: string): readonly string[] {
  return nodeName === "callout" ? CALLOUT_VARIANTS : [];
}

export type SortDirection = "ascending" | "descending";

const numeric = (cell: string): number | null => {
  const cleaned = cell.replace(/[,\s%$€£]/g, "");
  return cleaned !== "" && Number.isFinite(Number(cleaned)) ? Number(cleaned) : null;
};

/**
 * The order the body rows take when sorted by `column`: row indexes, stable for equal cells. A column whose every
 * non-empty cell is a number sorts as numbers (so 9 comes before 10), otherwise as text; empty cells always go last.
 */
export function sortOrder(rows: string[][], column: number, direction: SortDirection): number[] {
  const cells = rows.map((row) => (row[column] ?? "").trim());
  const filled = cells.filter((cell) => cell !== "");
  const asNumbers = filled.length > 0 && filled.every((cell) => numeric(cell) !== null);
  const sign = direction === "ascending" ? 1 : -1;
  const compare = (a: string, b: string) => (asNumbers ? (numeric(a) ?? 0) - (numeric(b) ?? 0) : a.localeCompare(b, undefined, { sensitivity: "base", numeric: true }));
  return cells
    .map((cell, index) => ({ cell, index }))
    .sort((a, b) => {
      if (a.cell === "" || b.cell === "") return a.cell === b.cell ? a.index - b.index : a.cell === "" ? 1 : -1;
      return sign * compare(a.cell, b.cell) || a.index - b.index;
    })
    .map((entry) => entry.index);
}

/** Whether `order` already is the table's own order, so Sort can say so instead of writing an undo step that changes nothing. */
export function isIdentity(order: number[]): boolean {
  return order.every((value, index) => value === index);
}

/** Whether an image has no alt text yet, which the card shows as "(none)" beside the proposal. */
export function altIsMissing(alt: string | null | undefined): boolean {
  return !alt || alt.trim() === "";
}
