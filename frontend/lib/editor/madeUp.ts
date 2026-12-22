import { spelledNumber } from "./drawingDrift";

/**
 * "Every box and number is in your text. Anything the AI made up is marked." (AGENT-PLAN 70.4, board AskDrawing.html). A plain comparison,
 * no model call: a number has to be in the text as it is, and a label has to share at least one of its words with it, so a shorter name
 * for something the text describes is not called made up.
 */

/** Words that say nothing about where a label comes from. */
const COMMON = new Set("a an and are as at back be by call calls can data does each for from get gets go goes has have if in into is it its more no not of off on one or out over per send sends so step take takes than that the then this to up use uses when with without yes your".split(" "));
const TIMES: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9 };

const NUMBER = /(\d+(?:[.,]\d+)*)(?:\s?([kmb])\b)?/gi;

type Said = { value: number; written: string };

/** The numbers `text` says, in digits or in words. */
function numbersIn(text: string): Said[] {
  const digits = [...text.matchAll(NUMBER)].map(([whole, written, times]): Said => ({ value: Number(written.replace(/,(?=\d{3}(?!\d))/g, "").replace(",", ".")) * (TIMES[times?.toLowerCase()] ?? 1), written: whole }));
  const words = (text.match(/[a-z]+/gi) ?? []).flatMap((written): Said[] => {
    const value = spelledNumber(written.toLowerCase());
    return value === null ? [] : [{ value, written }];
  });
  return [...digits, ...words].filter(({ value }) => Number.isFinite(value));
}

/** The numbers of `words` that `text` does not have, as they are written. "One" is left out: it is a word like any other. */
export function strangeNumbers(words: string, text: string): string[] {
  const said = new Set(numbersIn(text).map(({ value }) => value));
  return [...new Set(numbersIn(words).filter(({ value }) => value !== 1 && !said.has(value)).map(({ written }) => written))];
}

/** The part of a word that its forms share, near enough: "retries" and "retried", "queue" and "queued". */
const stem = (word: string) => (word.length <= 4 ? word.replace(/s$/, "") : word.replace(/(?:ies|ied|ying|ing|ers?|ed|es|s|e|y)$/, ""));

const wordsOf = (text: string) => (text.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().match(/[\p{L}][\p{L}\p{N}]*/gu) ?? []).filter((word) => !COMMON.has(word));

/** "Worker 1" beside "Worker 2" is a name, not a count. */
function isNaming(label: string, all: readonly string[]): boolean {
  const name = /^(.*\p{L})\s*#?\d$/u.exec(label.trim())?.[1];
  return name !== undefined && all.some((other) => other !== label && new RegExp(`^\\s*#?\\d$`).test(other.trim().slice(name.length)) && other.trim().startsWith(name));
}

export type MadeUp = { label: string; /** What about it is not in the text: a number of it, or the whole of it. */ what: "number" | "words" };

/**
 * Which labels say something that is not in `text`. `names` are what things are called; `other` words (what an arrow says, a cell) are the
 * drawing's own way of putting it, so only their numbers are held against the text.
 */
export function madeUp(names: readonly string[], other: readonly string[], text: string): MadeUp[] {
  const words = wordsOf(text);
  const stems = new Set(words.map(stem));
  const known = (word: string) => stems.has(stem(word)) || (word.length >= 5 && words.some((other) => other.length >= 5 && (other.startsWith(word.slice(0, 5)) || other.includes(word))));
  const all = [...names, ...other].map((label) => label.trim());
  const named = new Set(names.map((name) => name.trim()));
  return [...new Set(all.filter(Boolean))].flatMap((label): MadeUp[] => {
    if (!isNaming(label, all) && strangeNumbers(label, text).length > 0) return [{ label, what: "number" }];
    if (!named.has(label)) return [];
    const own = wordsOf(label).filter((word) => spelledNumber(word) === null);
    return own.length > 0 && !own.some(known) ? [{ label, what: "words" }] : [];
  });
}

/** The labels as a sentence quotes them: “a”, “b” and 2 more. */
export function quoted(labels: readonly string[], most = 4): string {
  const shown = labels.slice(0, most).map((label) => `“${label}”`);
  const rest = labels.length - shown.length;
  if (rest > 0) return `${shown.join(", ")} and ${rest} more`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}` : (shown[0] ?? "");
}
