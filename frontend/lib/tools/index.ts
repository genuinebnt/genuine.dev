/**
 * The ⌘K palette's utilities: given what was typed, the answers worth showing
 * above the search results. Each recogniser reads one kind of question and says
 * `null` for anything else; the first that understands the text answers, so one
 * line is never read two ways.
 */

import { recogniseBases } from "./bases";
import { recogniseColours } from "./colour";
import { recogniseDates } from "./datetime";
import { recogniseEncoding } from "./encode";
import { evaluateExpression } from "./expression";
import { recogniseText } from "./text";
import { groupedNumber, plainNumber, type Recogniser, type ToolEnv, type ToolKind, type ToolResult } from "./types";
import { recogniseUnits } from "./units";

export { hashResult, parseHashRequest } from "./encode";
export type { HashRequest } from "./encode";
export type { ToolEnv, ToolKind, ToolResult } from "./types";

/** A leading `=` asks for the utilities alone, so a word like "hash" is not left to be read as a search. */
export const TOOLS_PREFIX = "=";

function calculation(raw: string): ToolResult[] | null {
  const value = evaluateExpression(raw);
  if (value === null) return null;
  const facts: [string, string][] = [];
  if (Number.isSafeInteger(value) && value >= 0) {
    facts.push(["Hex", `0x${value.toString(16)}`], ["Binary", `0b${value.toString(2)}`]);
  }
  if (Math.abs(value) >= 1e5 || (value !== 0 && Math.abs(value) < 1e-3)) facts.push(["Scientific", value.toExponential(4)]);
  return [{ id: "calc:result", kind: "calc", title: groupedNumber(value), sub: raw.trim(), copy: plainNumber(value), facts }];
}

/** In the order they are tried: the narrow, explicit forms first and bare arithmetic last. */
const RECOGNISERS: Recogniser[] = [
  recogniseEncoding,
  recogniseText,
  recogniseDates,
  recogniseBases,
  recogniseColours,
  recogniseUnits,
  calculation,
];

/** Kinds that are commands by their opening word; a search that happens to start with one should not be taken over. */
const COMMAND_KINDS: ReadonlySet<ToolKind> = new Set(["text", "encode"]);

export type ToolAnswer = { results: ToolResult[]; forced: boolean; commandLike: boolean };

export function runTools(raw: string, env: ToolEnv): ToolAnswer | null {
  const forced = raw.trimStart().startsWith(TOOLS_PREFIX);
  const text = forced ? raw.trimStart().slice(TOOLS_PREFIX.length) : raw;
  if (text.trim().length < 2 && !forced) return null;
  for (const recognise of RECOGNISERS) {
    const results = recognise(text, env);
    if (results && results.length > 0) return { results, forced, commandLike: COMMAND_KINDS.has(results[0].kind) };
  }
  return null;
}
