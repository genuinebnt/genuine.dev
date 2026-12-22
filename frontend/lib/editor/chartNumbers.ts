/** The numbers of a `:::chart`, read from its body and written back (`render::chart` reads the same lines). */

/** The first row names the rows and then each series; the others hold a name and one number per series. */
export type Numbers = string[][];

/** As many as `render::chart` draws. */
export const MAX_SERIES = 8;
export const MAX_ROWS = 24;

/** Where the block's inner lines are: after the opening line, up to the closing fence. */
function bodyOf(source: string): { before: string[]; body: string[]; after: string[] } {
  const lines = source.split("\n");
  const end = lines.findLastIndex((line, index) => index > 0 && /^\s*:{3,}\s*$/.test(line));
  const until = end === -1 ? lines.length : end;
  return { before: lines.slice(0, 1), body: lines.slice(1, until), after: lines.slice(until) };
}

/** The cells of a line, or `null` for the `|---|` line of a Markdown table. */
function cellsOf(line: string): string[] | null {
  const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
  return cells.every((cell) => /^[-:]+$/.test(cell)) ? null : cells;
}

/** Every row as long as the longest, with the smallest table that can be drawn where there is none. */
export function readNumbers(source: string): Numbers {
  const rows = bodyOf(source)
    .body.filter((line) => line.trim())
    .map(cellsOf)
    .filter((cells) => cells !== null);
  const width = Math.max(2, ...rows.map((row) => row.length));
  const table = rows.map((row) => [...row, ...Array<string>(width - row.length).fill("")]);
  if (table.length === 0) table.push(["", "Value"]);
  if (table.length === 1) table.push(["Row 1", ...Array<string>(width - 1).fill("0")]);
  return table;
}

export function writeNumbers(source: string, numbers: Numbers): string {
  const { before, body, after } = bodyOf(source);
  // Without bars at its ends, an empty first or last cell would be read as the line's edge.
  const bars = body.some((line) => line.trim().startsWith("|")) || numbers.some((row) => !row[0] || !row.at(-1));
  const lines = numbers.map((row) => (bars ? `| ${row.join(" | ")} |` : row.join(" | ")));
  return [...before, ...lines, ...(after.length ? after : [":::"])].join("\n");
}

/** What was typed in a cell, as the chart can hold it, or `null` for a value that is not a number of zero or more. */
export function cleanCell(row: number, column: number, typed: string): string | null {
  const cell = typed.replace(/[|\n]/g, "/").trim();
  if (row === 0 || column === 0) return cell;
  return /^\+?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(cell.replace(/[,_]/g, "")) ? cell : null;
}

export const setCell = (numbers: Numbers, row: number, column: number, cell: string): Numbers =>
  numbers.map((cells, at) => (at === row ? cells.map((was, index) => (index === column ? cell : was)) : cells));

/** A new row or series starts with a name to type over and zeros, so the chart is drawn all along. */
export const addRow = (numbers: Numbers): Numbers => [...numbers, [`Row ${numbers.length}`, ...Array<string>(numbers[0].length - 1).fill("0")]];
export const addColumn = (numbers: Numbers): Numbers => numbers.map((cells, at) => [...cells, at === 0 ? `Column ${cells.length}` : "0"]);

export const removeRow = (numbers: Numbers, row: number): Numbers => numbers.filter((_, at) => at !== row);
export const removeColumn = (numbers: Numbers, column: number): Numbers => numbers.map((cells) => cells.filter((_, at) => at !== column));
