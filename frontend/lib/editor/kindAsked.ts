import { BLOCK_KINDS, kindById, type BlockKind } from "./blockKinds";
import { asksQuestion } from "./asksQuestion";

/** The kind of block a question asks this one to become. `bare` when it asks for nothing else. */
export type KindAsked = { to: string; bare: boolean };

/** Something to be put with the block rather than made of it. */
const ADDS = /\b(?:add|insert|include|append|inside|within|beside|next to|below|above|under|after|before)\b/i;
const TURNS = /\b(?:convert|turn|change|transform|redraw|redo|rewrite|remake|make|switch|show|draw|write)\b(?:\s+(?:it|this|that|these|them|the|whole|all|of|block|diagram|drawing|picture|chart|table|list|code|text|paragraph|sequence))*\s+(?:(?:in)?to|as|an?)\s+/i;
const WRITTEN = /:{3}\s*([a-z][\w-]*)/gi;

const plain = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** The names a kind is asked for by in words, longest first, so "sequence diagram" is not read as something shorter. */
const NAMES: readonly { name: string; kind: BlockKind }[] = BLOCK_KINDS.filter(({ target }) => target)
  .flatMap((kind) => [...new Set([kind.label, ...kind.called].map(plain))].map((name) => ({ name, kind })))
  .sort((a, b) => b.name.length - a.name.length);

/**
 * The other kind of block that `question` names for a block of the kind `from`: by its id, as in `:::flow`, or in words, as in "turn this
 * into a bar chart". Nothing is guessed: a question that names none is the model's to read.
 */
export function kindAsked(question: string, from: string | null): KindAsked | null {
  if (asksQuestion(question) || ADDS.test(question.replace(WRITTEN, ""))) return null;
  const written = [...question.matchAll(WRITTEN)].map(([, id]) => kindById(id.toLowerCase())).find((kind) => kind?.target && kind.id !== from);
  const turn = TURNS.exec(question);
  const wanted = turn && plain(question.slice(turn.index + turn[0].length).replace(WRITTEN, " ").replace(/^\s*(?:an?|the|one)\s+/i, ""));
  const named = wanted ? NAMES.find(({ name }) => wanted.startsWith(name)) : undefined;
  // What stands after the name says how it should be: "a table with one row for each step".
  const rest = named && wanted ? wanted.slice(named.name.length - 1).replace(/^\s*(?:block|please|instead)\s*$/, "").trim() : (wanted ?? "").trim();
  if (written) return { to: written.id, bare: turn !== null ? rest === "" : plain(question.replace(WRITTEN, " ")).trim() === "" };
  return named && named.kind.id !== from ? { to: named.kind.id, bare: rest === "" } : null;
}

/** Whether a request speaks of any kind of block, so that the model has to know how each is written. */
export const namesAKind = (question: string): boolean => question.includes(":::") || NAMES.some(({ name }) => plain(question).includes(name));
