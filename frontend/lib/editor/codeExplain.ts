/**
 * The tools that explain code: Command explainer, Regex explainer, Complexity note and Error decoder (AGENT-PLAN §64.3). Each asks
 * the model for a small JSON answer and then checks it here instead of trusting it: a part of a command or expression must be
 * quoted from the selection, a regular expression's examples are run against the real `RegExp`, and a complexity note is
 * always marked as an estimate. No React and no editor.
 */
import { unquotedClaims } from "./codeActions";

export type Part = { text: string; meaning: string };

/** The longest example string run against a pattern, and how many. A pattern with nested repetition takes time exponential in its input, so a short cap keeps the worst case under a moment. */
export const EXAMPLE_MAX_CHARS = 24;
export const EXAMPLE_MAX_COUNT = 6;

const normalise = (text: string) => text.replace(/\s+/g, " ").trim();
const asText = (value: unknown, limit: number) => (typeof value === "string" ? normalise(value).slice(0, limit) : "");

/** The JSON object in an answer: bare, fenced, or with a sentence around it. `null` when there is none. */
export function readJson(answer: string): Record<string, unknown> | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(answer)?.[1] ?? answer;
  const start = fenced.indexOf("{");
  const end = fenced.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const value: unknown = JSON.parse(fenced.slice(start, end + 1));
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Inline code that survives backticks inside it. */
export function inlineCode(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return longest > 0 ? `${fence} ${text} ${fence}` : `${fence}${text}${fence}`;
}

function readParts(json: Record<string, unknown>): Part[] {
  const parts = Array.isArray(json.parts) ? json.parts : [];
  return parts.flatMap((part) => {
    const text = asText((part as { text?: unknown })?.text, 200);
    const meaning = asText((part as { meaning?: unknown })?.meaning, 240);
    return text && meaning ? [{ text, meaning }] : [];
  });
}

/** The parts whose text really is in `source`, and how many were left out because it was not. */
function quotedParts(parts: Part[], source: string): { kept: Part[]; dropped: number } {
  const haystack = normalise(source);
  const kept = parts.filter((part) => haystack.includes(normalise(part.text)));
  return { kept, dropped: parts.length - kept.length };
}

const PARTS_SHAPE = `{"parts":[{"text":"<copied exactly from the selection>","meaning":"<one short sentence>"}]`;

export const COMMAND_INSTRUCTION = `Explain the shell command in the selection flag by flag, for a reader who has not seen it. Answer with JSON only, in this shape: ${PARTS_SHAPE}}. Every "text" is copied exactly from the command: the program, each flag, each argument, each pipe. Explain only what is there; add no flags.`;

export const REGEX_INSTRUCTION = `Explain the regular expression in the selection part by part. Answer with JSON only, in this shape: ${PARTS_SHAPE},"matches":["<two short strings it matches>"],"nonMatches":["<one short string it does not match>"]}. Every "text" is copied exactly from the expression. Keep each example under ${EXAMPLE_MAX_CHARS} characters.`;

export const COMPLEXITY_INSTRUCTION = `Give the time and space complexity of the code in the selection. Answer with JSON only, in this shape: {"time":"O(...)","space":"O(...)","why":"<one or two sentences naming the loop, call or structure that decides it>"}. If you quote code in "why", copy it exactly.`;

/** The tokens of a shell command that look like flags (`-x`, `--long`, `--long=value`), as written. */
export function flagsIn(command: string): string[] {
  return [...new Set(command.split(/\s+/).filter((token) => /^--?[A-Za-z][\w-]*/.test(token)).map((token) => token.replace(/=.*$/s, "")))];
}

/** The single-letter flags written together in a command, each as it would be alone: `tar -xzf` has `-x`, `-z` and `-f`. */
function bundledFlags(command: string): string[] {
  return flagsIn(command).flatMap((flag) => (/^-[A-Za-z]{2,}$/.test(flag) ? lettersOf(flag) : []));
}
const lettersOf = (flag: string) => [...flag.slice(1)].map((letter) => `-${letter}`);

export type CommandExplanation = { parts: Part[]; dropped: number; unexplained: string[] };

/**
 * A command explanation: only parts quoted from the command (or one letter of flags written together) stay (so a flag the command does not have can never be explained),
 * and flags of the command that no kept part mentions are listed so the card says what is left unexplained.
 */
export function checkCommand(answer: string, command: string): CommandExplanation | null {
  const json = readJson(answer);
  if (!json) return null;
  const { kept, dropped } = quotedParts(readParts(json), [command, ...bundledFlags(command)].join(" "));
  if (kept.length === 0) return null;
  const covered = kept.map((part) => part.text).join(" ");
  const explained = (flag: string) => covered.includes(flag) || (bundledFlags(flag).length > 0 && lettersOf(flag).every((letter) => kept.some((part) => part.text === letter)));
  return { parts: kept, dropped, unexplained: flagsIn(command).filter((flag) => !explained(flag)) };
}

/** The pattern and flags of a selection written as `/pattern/flags` or as the bare pattern; `error` when `RegExp` cannot read it. */
export function parseRegexSelection(selected: string): { source: string; flags: string } | { error: string } {
  const text = selected.trim();
  const literal = /^\/(.+)\/([a-z]*)$/s.exec(text);
  const source = literal ? literal[1] : text.replace(/^r?#*"(.*)"#*$/s, "$1");
  const flags = literal ? literal[2] : "";
  if (!source) return { error: "nothing selected" };
  try {
    new RegExp(source, flags);
    return { source, flags };
  } catch (error) {
    return { error: error instanceof Error ? error.message.replace(/^Invalid regular expression: /, "") : "not a regular expression" };
  }
}

export type RegexClaims = { parts: Part[]; dropped: number; matches: string[]; nonMatches: string[] };

const examples = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.length > 0 && item.length <= EXAMPLE_MAX_CHARS) : []);

/** What the model claimed about an expression: parts quoted from it, and the strings it said do and do not match. Nothing is run yet. */
export function readRegexAnswer(answer: string, source: string): RegexClaims | null {
  const json = readJson(answer);
  if (!json) return null;
  const { kept, dropped } = quotedParts(readParts(json), source);
  const unique = (items: string[]) => [...new Set(items)].slice(0, EXAMPLE_MAX_COUNT);
  const matches = unique(examples(json.matches));
  const nonMatches = unique(examples(json.nonMatches));
  return kept.length + matches.length + nonMatches.length === 0 ? null : { parts: kept, dropped, matches, nonMatches };
}

export type SettledExample = { text: string; matches: boolean };
export type SettledRegex = { parts: Part[]; droppedParts: number; confirmed: SettledExample[]; wrong: { text: string; claimed: "match" | "no match" }[] };

/**
 * Settles the model's examples against what the real expression did: a string it said matches that does not (or the other way
 * round) is dropped and named, so the card never shows a claim the expression disproves.
 */
export function settleExamples(claims: RegexClaims, results: { matches: boolean[]; nonMatches: boolean[] }): SettledRegex {
  const confirmed: SettledExample[] = [];
  const wrong: SettledRegex["wrong"] = [];
  claims.matches.forEach((text, index) => (results.matches[index] ? confirmed.push({ text, matches: true }) : wrong.push({ text, claimed: "match" })));
  claims.nonMatches.forEach((text, index) => (results.nonMatches[index] ? wrong.push({ text, claimed: "no match" }) : confirmed.push({ text, matches: false })));
  return { parts: claims.parts, droppedParts: claims.dropped, confirmed, wrong };
}

/** Runs each string against the expression; a string that makes `RegExp` throw counts as no match. Used directly in tests and by the worker. */
export function runExamples(source: string, flags: string, strings: string[]): boolean[] {
  const pattern = new RegExp(source, flags.replace(/[gy]/g, ""));
  return strings.map((text) => pattern.test(text));
}

export type ComplexityNote = { time: string; space: string; why: string; note: string };

const BIG_O = /^O\([^()]*(?:\([^()]*\)[^()]*)*\)$/;

/** The note for a complexity answer, or `null` when it is not Big-O. The sentence that it is an estimate is added here, not asked of the model. */
export function checkComplexity(answer: string, code: string): { note: ComplexityNote; unquoted: string[] } | null {
  const json = readJson(answer);
  if (!json) return null;
  const time = asText(json.time, 40);
  const space = asText(json.space, 40);
  if (!BIG_O.test(time) || !BIG_O.test(space)) return null;
  const why = asText(json.why, 320);
  return { note: { time, space, why, note: `Time ${time}, space ${space}.${why ? ` ${why.replace(/\s*$/, "")}` : ""} This is an estimate from reading the code, not a measurement.` }, unquoted: unquotedClaims(why, code) };
}

export const ERROR_INSTRUCTION = `Explain the error below for a reader of a technical blog post: what it says, why this code causes it and what to change, in two to four plain sentences. Name the line or the call that causes it. If you quote code, copy it exactly from the block. Answer with prose only, no code fence.`;

/** What the error decoder sends: the code, then the error, each clipped (a compiler's cause is near the start or the end of the output). */
export function errorMaterial(code: string, error: string): string {
  return `The code:\n${code.slice(0, 3000)}\n\nThe error:\n${error.trim().slice(0, 1500)}`;
}

/** The Markdown inserted after the block for a command explanation: a list of `part — meaning`. */
export function commandMarkdown(parts: Part[]): string {
  return parts.map((part) => `- ${inlineCode(part.text)}: ${part.meaning}`).join("\n");
}

/** The Markdown for an expression's explanation: its parts, then the examples that were run and held. */
export function regexMarkdown(settled: SettledRegex): string {
  const parts = settled.parts.map((part) => `- ${inlineCode(part.text)}: ${part.meaning}`).join("\n");
  const list = (items: SettledExample[]) => items.map((item) => inlineCode(item.text)).join(", ");
  const matching = settled.confirmed.filter((item) => item.matches);
  const missing = settled.confirmed.filter((item) => !item.matches);
  const lines = [matching.length ? `Matches ${list(matching)}.` : "", missing.length ? `Does not match ${list(missing)}.` : ""].filter(Boolean).join(" ");
  return [parts, lines].filter(Boolean).join("\n\n");
}
