import { ANOTHER_KIND, askedAgain, askUntilRight, CHANGES_NOTHING, MAY_BE_ANOTHER_KIND, parseJsonObject, saysAnotherKind, type Ask } from "./repairLoop";

/**
 * Asking about a block and getting words, or small changes with a tick each (AGENT-PLAN 70.3). How a change is written depends on the
 * block (`Edits`); what is done with an answer does not. Nothing here touches the post.
 */

/** One thing the author may want without the others. */
export type Change<Edit> = { words: string; edits: Edit[] };

export type Proposal<Edit> = {
  question: string;
  /** The block the changes were written for. */
  base: string;
  answer: string;
  changes: Change<Edit>[];
};

/** A block with some changes made: `fresh` are the lines or elements they wrote, by their new numbers. */
export type EditedBlock = { block: string; fresh: number[] };

/** The part of a block that was pointed at: what the drawing calls it, and the line or element it is, by number. */
export type NumberedPart = {
  id: string;
  name: string;
  line: number;
  /** Every line or element it is written as, when it is more than `line`. */
  lines?: number[];
};

/** What is wrong with a block, in words the model can act on; empty when it can be drawn. */
export type CheckBlock = (block: string) => string[] | Promise<string[]>;

/** How one kind of block is changed. */
export type Edits<Edit> = {
  /** What the model is told: the edits there are, and the rules for them. */
  instruction: string;
  /** The block as the model reads it. */
  text: string;
  /** What a part is called there, as in "on line 4". */
  where: (part: NumberedPart) => string;
  read: (value: unknown) => Edit | null;
  /** The block with `changes` made, or why one of them cannot be. */
  apply: (changes: readonly Change<Edit>[]) => { ok: EditedBlock } | { error: string };
};

export type ChangesAnswer<Edit> = { ok: true; proposal: Proposal<Edit> } | { ok: false; problems: string[]; /** The author wants another kind of block, which changes do not make. */ anotherKind?: boolean };

/** The start of every instruction: the shape of an answer. */
export const answerShape = (what: string, example: string) => `Answer with JSON only: {"answer": "", "changes": []}.
When the author asks to explain something, write "answer" in one to three plain sentences and leave "changes" empty. When they ask for a change, list the smallest changes that make it, and leave "answer" empty unless a sentence is needed.
A change is {"words": "${example}", "edits": [...]}: "words" says in one short line what it does for the reader, and each edit is one of
${what}
Rules: at most five changes. Put edits that only make sense together in one change, and what the author may want without the other in separate ones. Use names and numbers from the text around the block where it has them, and never state a number it does not give. When the text does not say what was asked for, write in "answer" that it does not, and what it would have to say, instead of making something up. Leave everything you were not asked about as it is.`;

const CHANGE_LIMIT = 8;

function readChanges<Edit>(value: unknown, read: Edits<Edit>["read"]): Change<Edit>[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return null;
  const changes = value.map((item: unknown): Change<Edit> | null => {
    const change = item as { words?: unknown; edits?: unknown } | null;
    if (!change || typeof change.words !== "string" || !change.words.trim() || !Array.isArray(change.edits) || change.edits.length === 0) return null;
    const edits = change.edits.map(read);
    return edits.every((edit) => edit !== null) ? { words: change.words.trim(), edits } : null;
  });
  return changes.every((change) => change !== null) ? changes : null;
}

/**
 * Asks `question` about a block. Changes that cannot be made, or leave a block that cannot be drawn, go back to the model; what was
 * already wrong with the block does not. An answer that never becomes right is not shown. `mayTurn` lets the model say that the author
 * wants another kind of block.
 */
export async function askForChanges<Edit>(ask: Ask, block: string, edits: Edits<Edit>, check: CheckBlock, question: string, part: NumberedPart | null, abandoned: () => boolean = () => false, mayTurn = false): Promise<ChangesAnswer<Edit>> {
  const known = new Set(await check(block));
  const pointed = part ? `They tapped “${part.name}”, ${edits.where(part)}; “it” means that.\n` : "";
  const first = `${edits.instruction}\n\n${pointed}The author asks: ${question}${mayTurn ? `\n${MAY_BE_ANOTHER_KIND}` : ""}`;

  const result = await askUntilRight<Proposal<Edit> | typeof ANOTHER_KIND>(
    ask,
    first,
    askedAgain(first),
    edits.text,
    async (reply) => {
      const said = parseJsonObject(reply) as { answer?: unknown; changes?: unknown } | null;
      if (mayTurn && saysAnotherKind(said)) return { value: ANOTHER_KIND, problems: [] };
      const changes = readChanges(said?.changes, edits.read);
      if (!said || !changes) return { value: null, problems: ['the answer was not a JSON object with "answer" and "changes", each change with "words" and "edits"'] };
      const answer = typeof said.answer === "string" ? said.answer.trim() : "";
      if (changes.length === 0) return answer ? { value: { question, base: block, answer, changes }, problems: [] } : { value: null, problems: ["the answer had neither words nor changes"] };
      if (changes.length > CHANGE_LIMIT) return { value: null, problems: [`${changes.length} changes is too many; at most five`] };
      const edited = edits.apply(changes);
      if ("error" in edited) return { value: null, problems: [edited.error] };
      if (edited.ok.block === block) return { value: null, problems: [CHANGES_NOTHING] };
      const problems = (await check(edited.ok.block)).filter((problem) => !known.has(problem));
      return problems.length > 0 ? { value: null, problems } : { value: { question, base: block, answer, changes }, problems: [] };
    },
    abandoned,
  );
  if (!result.ok) return result;
  return result.value === ANOTHER_KIND ? { ok: false, problems: [], anotherKind: true } : { ok: true, proposal: result.value };
}
