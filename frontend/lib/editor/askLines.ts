import { answerShape, type Change, type EditedBlock, type Edits } from "./askChanges";

/**
 * Changes to a block that is written as lines: a chart's rows, a struct's fields, sliders, Mermaid, code (AGENT-PLAN 70.3, board
 * AskDrawing.html). What an answer does not name stays as it was.
 */

/** One edit, by the line numbers of the block as it was asked about; the opening line is 1. */
export type LineEdit =
  | { do: "set"; line: number; text: string }
  | { do: "after"; line: number; text: string }
  | { do: "remove"; line: number }
  /** The same lines in another order, in the places they have between them. */
  | { do: "order"; lines: number[] };

/** What closes a directive, or a code block. */
const isFence = (line: string) => /^(?::{3,}|`{3,}|~{3,})\s*$/.test(line);

/** What is between a block's opening line and its closing fence. */
export function blockBody(block: string): string {
  const lines = block.split("\n");
  const last = lines.findLastIndex(isFence);
  return lines.slice(1, last > 0 ? last : undefined).join("\n");
}

/** Makes `changes` in `block`, or says which of them cannot be made. */
export function editLines(block: string, changes: readonly Change<LineEdit>[]): { ok: EditedBlock } | { error: string } {
  const lines = block.split("\n");
  const last = lines.findLastIndex(isFence);
  // Lines 1 to `count` may be changed; the closing fence may not.
  const count = last > 0 ? last : lines.length;
  const now = lines.map((text) => ({ text: [text] as string[], fresh: false, added: [] as string[] }));
  const settled = new Set<number>();
  let order = lines.map((_, index) => index);

  for (const edit of changes.flatMap((change) => change.edits)) {
    const named = edit.do === "order" ? edit.lines : [edit.line];
    const wrong = named.find((line) => !Number.isInteger(line) || line < 1 || line > count);
    if (wrong !== undefined) return { error: `there is no line ${wrong} to change; the block has lines 1 to ${count}` };
    if (edit.do === "after") {
      now[edit.line - 1].added.push(...edit.text.split("\n"));
      continue;
    }
    if (edit.do === "order") {
      if (new Set(named).size !== named.length || named.includes(1)) return { error: "an order names each line once and leaves line 1 where it is" };
      const places = named.map((line) => order.indexOf(line - 1)).sort((a, b) => a - b);
      const next = [...order];
      places.forEach((place, at) => (next[place] = named[at] - 1));
      order = next;
      continue;
    }
    if (settled.has(edit.line)) return { error: `line ${edit.line} is changed twice` };
    if (edit.do === "remove" && edit.line === 1) return { error: "line 1 opens the block and cannot be removed" };
    settled.add(edit.line);
    now[edit.line - 1].text = edit.do === "remove" ? [] : edit.text.split("\n");
    now[edit.line - 1].fresh = edit.do === "set";
  }

  const written: string[] = [];
  const fresh: number[] = [];
  const write = (texts: readonly string[], isFresh: boolean) => {
    for (const text of texts) {
      written.push(text);
      if (isFresh) fresh.push(written.length);
    }
  };
  for (const index of order) {
    write(now[index].text, now[index].fresh);
    write(now[index].added, true);
  }
  return { ok: { block: written.join("\n"), fresh } };
}

const INSTRUCTION = `You help the author of an article with one block of it. The text you are given is the block, with its lines numbered.
${answerShape(
  `{"do":"set","line":3,"text":"the line written anew"}
{"do":"after","line":4,"text":"a new line under line 4"}
{"do":"remove","line":5}
{"do":"order","lines":[5,3,4]}`,
  "Add a bar, Sharded, 19 µs",
)}
Every edit uses the line numbers of the block as it is given, whatever the other edits do. Write lines without their number.`;

function readEdit(value: unknown): LineEdit | null {
  const edit = value as Partial<Record<"do" | "line" | "text" | "lines", unknown>> | null;
  if (!edit || typeof edit !== "object") return null;
  const { line, text, lines } = edit;
  if ((edit.do === "set" || edit.do === "after") && typeof line === "number" && typeof text === "string") return { do: edit.do, line, text };
  if (edit.do === "remove" && typeof line === "number") return { do: "remove", line };
  if (edit.do === "order" && Array.isArray(lines) && lines.every((item) => typeof item === "number")) return { do: "order", lines };
  return null;
}

/** How `block` is changed line by line; `syntax` is how a block of its kind is written, from the catalogue. */
export const lineEdits = (block: string, syntax: string): Edits<LineEdit> => ({
  instruction: `${INSTRUCTION}\nHow this block is written: ${syntax.slice(0, 1_000)}`,
  text: block
    .split("\n")
    .map((line, index) => `${index + 1}  ${line}`)
    .join("\n"),
  where: (part) => `on line ${part.line}`,
  read: readEdit,
  apply: (changes) => editLines(block, changes),
});
