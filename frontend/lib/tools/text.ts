/**
 * Writing helpers: word counts and reading time for pasted text, slugs, and case
 * conversion. Reading time and slugs follow the site's own rules (200 words a
 * minute, rounded up, never under a minute; lowercase ASCII words joined by
 * hyphens) so a number seen here matches what the published page will say.
 */

import { groupedNumber, type ToolResult } from "./types";

const WORDS_PER_MINUTE = 200;
/** Pasted text this long is described without being asked. */
export const PASTE_WORD_THRESHOLD = 25;

export function countWords(text: string): number {
  return text.trim() === "" ? 0 : text.trim().split(/\s+/).length;
}

export function readingMinutes(words: number): number {
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Splits into lower-case words at spaces, punctuation, underscores and camelCase humps. */
function wordsOf(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => word.toLowerCase());
}

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Words that stay lower-case inside a title unless they open it. */
const SMALL_WORDS = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "in", "nor", "of", "on", "or", "the", "to", "vs"]);

const CASES: Record<string, { label: string; apply: (text: string) => string }> = {
  upper: { label: "UPPER CASE", apply: (t) => t.toUpperCase() },
  lower: { label: "lower case", apply: (t) => t.toLowerCase() },
  title: {
    label: "Title Case",
    apply: (t) => t.toLowerCase().replace(/\p{L}[\p{L}\p{N}']*/gu, (word, at: number) => (at > 0 && SMALL_WORDS.has(word) ? word : capitalise(word))),
  },
  sentence: { label: "Sentence case", apply: (t) => capitalise(t.toLowerCase()) },
  camel: { label: "camelCase", apply: (t) => wordsOf(t).map((w, i) => (i === 0 ? w : capitalise(w))).join("") },
  pascal: { label: "PascalCase", apply: (t) => wordsOf(t).map(capitalise).join("") },
  snake: { label: "snake_case", apply: (t) => wordsOf(t).join("_") },
  kebab: { label: "kebab-case", apply: (t) => wordsOf(t).join("-") },
  constant: { label: "CONSTANT_CASE", apply: (t) => wordsOf(t).join("_").toUpperCase() },
};

const CASE_ALIASES: Record<string, string> = {
  uppercase: "upper", caps: "upper", lowercase: "lower", titlecase: "title", sentencecase: "sentence",
  camelcase: "camel", pascalcase: "pascal", snakecase: "snake", kebabcase: "kebab", dash: "kebab", constantcase: "constant", screaming: "constant",
};

function stats(text: string, id: string, sub: string): ToolResult {
  const words = countWords(text);
  const minutes = readingMinutes(words);
  const sentences = (text.match(/[.!?]+(?:\s|$)/g) ?? []).length || (words > 0 ? 1 : 0);
  return {
    id,
    kind: "text",
    title: `${groupedNumber(words)} ${words === 1 ? "word" : "words"} · ${minutes} min read`,
    sub,
    copy: `${words} words, ${minutes} min read`,
    facts: [
      ["Characters", groupedNumber(text.length)],
      ["Without spaces", groupedNumber(text.replace(/\s/g, "").length)],
      ["Sentences", String(sentences)],
      ["Lines", String(text.split("\n").length)],
    ],
  };
}

/** `word rest-of-line`, keeping the rest exactly as typed (case and spacing matter to the converters). */
function afterWord(raw: string, pattern: RegExp): string | null {
  const m = pattern.exec(raw.trimStart());
  return m && m[1].trim() !== "" ? m[1] : null;
}

export function recogniseText(raw: string): ToolResult[] | null {
  const counted = afterWord(raw, /^(?:words?|wc|count|stats)\s+([\s\S]+)$/i) ?? afterWord(raw, /^(?:reading|read) time\s+([\s\S]+)$/i);
  if (counted !== null) return [stats(counted, "text:stats", "words, characters and reading time")];

  const slug = afterWord(raw, /^(?:slug|slugify)\s+([\s\S]+)$/i);
  if (slug !== null) {
    const result = slugify(slug);
    return result ? [{ id: "text:slug", kind: "text", title: result, sub: "slug, as the site writes them", copy: result }] : null;
  }

  const convert = /^([a-z]+)(?:\s*case)?\s+([\s\S]+)$/i.exec(raw.trimStart());
  if (convert) {
    const name = convert[1].toLowerCase();
    const key = CASES[name] ? name : CASE_ALIASES[name] ?? CASE_ALIASES[`${name}case`];
    const found = key ? CASES[key] : undefined;
    if (found && convert[2].trim() !== "") {
      const result = found.apply(convert[2].trim());
      return [{ id: `text:${key}`, kind: "text", title: result, sub: found.label, copy: result }];
    }
  }

  // Text pasted in whole is described without a command.
  return countWords(raw) >= PASTE_WORD_THRESHOLD ? [stats(raw, "text:paste", "pasted text")] : null;
}
