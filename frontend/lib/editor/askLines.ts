import { askUntilRight, parseJsonObject, type Ask } from "./repairLoop";

/**
 * Asking about a block that is written as lines: a chart's rows, a struct's fields, sliders, a Mermaid diagram (AGENT-PLAN 70.3, board
 * AskDrawing.html). The model answers in words, or with changes to single lines; each change is one tick, and what it does not name
 * stays as it was. Whether a set of changes can be drawn is the block's own check. Nothing here touches the post.
 */

/** One edit, by the line numbers of the block as it was asked about; the opening line is 1. */
export type LineEdit =
  | { do: "set"; line: number; text: string }
  | { do: "after"; line: number; text: string }
  | { do: "remove"; line: number }
  /** The same lines in another order, in the places they have between them. */
  | { do: "order"; lines: number[] };

export type LineChange = { words: string; edits: LineEdit[] };

export type LineProposal = {
  question: string;
  /** The block the changes were written for. */
  base: string;
  answer: string;
  changes: LineChange[];
};

/** A block with some changes made: `fresh` are the lines they wrote, by their new numbers. */
export type EditedLines = { block: string; fresh: number[] };

/** The part of a block that was pointed at: what the drawing calls it, and the line it is written on. */
export type LinePart = { id: string; name: string; line: number };

/** What is wrong with a block, in words the model can act on; empty when it can be drawn. */
export type CheckBlock = (block: string) => string[] | Promise<string[]>;

const isFence = (line: string) => /^:{3,}\s*$/.test(line);

/** What is between a block's opening line and its closing fence. */
export function blockBody(block: string): string {
  const lines = block.split("\n");
  const last = lines.findLastIndex(isFence);
  return lines.slice(1, last > 0 ? last : undefined).join("\n");
}

/** Makes `changes` in `block`, or says which of them cannot be made. */
export function editLines(block: string, changes: readonly LineChange[]): { ok: EditedLines } | { error: string } {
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

/** The changes in `ticked`, made in the block they were written for; `null` when they do not go together. */
export function tickedLines(proposal: LineProposal, ticked: ReadonlySet<number>): EditedLines | null {
  const edited = editLines(proposal.base, proposal.changes.filter((_, index) => ticked.has(index)));
  return "ok" in edited ? edited.ok : null;
}

const INSTRUCTION = `You help the author of an article with one block of it. The text you are given is the block, with its lines numbered.
Answer with JSON only: {"answer": "", "changes": []}.
When the author asks to explain something, write "answer" in one to three plain sentences and leave "changes" empty. When they ask for a change, list the smallest changes that make it, and leave "answer" empty unless a sentence is needed.
A change is {"words": "Add a bar, Sharded, 19 µs", "edits": [...]}: "words" says in one short line what it does for the reader, and each edit is one of
{"do":"set","line":3,"text":"the line written anew"}
{"do":"after","line":4,"text":"a new line under line 4"}
{"do":"remove","line":5}
{"do":"order","lines":[5,3,4]}
Rules: at most five changes. Every edit uses the line numbers of the block as it is given, whatever the other edits do. Put edits that only make sense together in one change, and what the author may want without the other in separate ones. Write lines without their number. Use names and numbers from the text around the block where it has them, and never state a number it does not give. Leave every line you were not asked about as it is.`;

const CHANGE_LIMIT = 8;
/** What the server accepts as an instruction, less the words between its parts. */
const INSTRUCTION_ROOM = 3_950;

const isText = (value: unknown): value is string => typeof value === "string";
const isLine = (value: unknown): value is number => typeof value === "number";

function readEdit(value: unknown): LineEdit | null {
  const edit = value as Partial<Record<"do" | "line" | "text" | "lines", unknown>> | null;
  if (!edit || typeof edit !== "object") return null;
  if ((edit.do === "set" || edit.do === "after") && isLine(edit.line) && isText(edit.text)) return { do: edit.do, line: edit.line, text: edit.text };
  if (edit.do === "remove" && isLine(edit.line)) return { do: "remove", line: edit.line };
  if (edit.do === "order" && Array.isArray(edit.lines) && edit.lines.every(isLine)) return { do: "order", lines: edit.lines };
  return null;
}

function readChanges(value: unknown): LineChange[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return null;
  const changes = value.map((item: unknown): LineChange | null => {
    const change = item as { words?: unknown; edits?: unknown } | null;
    if (!change || !isText(change.words) || !change.words.trim() || !Array.isArray(change.edits) || change.edits.length === 0) return null;
    const edits = change.edits.map(readEdit);
    return edits.every((edit) => edit !== null) ? { words: change.words.trim(), edits } : null;
  });
  return changes.every((change) => change !== null) ? changes : null;
}

export type LineAnswer = { ok: true; proposal: LineProposal } | { ok: false; problems: string[] };

export type AskedBlock = {
  block: string;
  /** How a block of this kind is written, from the catalogue. */
  syntax: string;
  check: CheckBlock;
};

/**
 * Asks `question` about a block. Changes that cannot be made, or leave a block that cannot be drawn, go back to the model; what was
 * already wrong with the block does not. An answer that never becomes right is not shown.
 */
export async function askLines(ask: Ask, { block, syntax, check }: AskedBlock, question: string, part: LinePart | null, abandoned: () => boolean = () => false): Promise<LineAnswer> {
  const known = new Set(await check(block));
  const pointed = part ? `They tapped “${part.name}”, on line ${part.line}; “it” means that.\n` : "";
  const first = `${INSTRUCTION}\nHow this block is written: ${syntax.slice(0, 1_000)}\n\n${pointed}The author asks: ${question}`;
  const numbered = block
    .split("\n")
    .map((line, index) => `${index + 1}  ${line}`)
    .join("\n");

  const result = await askUntilRight<LineProposal>(
    ask,
    first,
    (answer, problems) => {
      const wrong = `These problems were found with it:\n${problems.map((problem) => `- ${problem}`).join("\n").slice(0, 600)}\nAnswer with the corrected JSON only.`;
      const room = INSTRUCTION_ROOM - first.length - wrong.length;
      return `${first}\nYour last answer was:\n${answer.slice(0, Math.max(0, room))}\n${wrong}`;
    },
    numbered,
    async (reply) => {
      const read = parseJsonObject(reply) as { answer?: unknown; changes?: unknown } | null;
      const changes = readChanges(read?.changes);
      if (!read || !changes) return { value: null, problems: ['the answer was not a JSON object with "answer" and "changes", each change with "words" and "edits"'] };
      const answer = isText(read.answer) ? read.answer.trim() : "";
      if (changes.length === 0) return answer ? { value: { question, base: block, answer, changes }, problems: [] } : { value: null, problems: ["the answer had neither words nor changes"] };
      if (changes.length > CHANGE_LIMIT) return { value: null, problems: [`${changes.length} changes is too many; at most five`] };
      const edited = editLines(block, changes);
      if ("error" in edited) return { value: null, problems: [edited.error] };
      if (edited.ok.block === block) return { value: null, problems: ["the changes leave the block as it was"] };
      const problems = (await check(edited.ok.block)).filter((problem) => !known.has(problem));
      return problems.length > 0 ? { value: null, problems } : { value: { question, base: block, answer, changes }, problems: [] };
    },
    abandoned,
  );
  return result.ok ? { ok: true, proposal: result.value } : result;
}
