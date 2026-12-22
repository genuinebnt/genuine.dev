/**
 * What the Clarity pass flags and what it promises to keep (AGENT-PLAN §64.3). The rules run in the
 * browser on the prose text `extractProseWithMap` gives (code and directive arguments are already out of
 * it); only the sentences they flag are ever sent to a model, and an answer that loses a fact is dropped.
 */
import { findStyleIssues, splitSentences, type StyleIssue, type StyleOptions } from "./styleChecks";

export type ClarityKind = "long-sentence" | "passive-chain" | "acronym" | "jargon";

/** A flagged spot, in the same text offsets as the style issues, with the sentence a fix would rewrite. */
export interface ClarityIssue {
  kind: ClarityKind;
  from: number;
  to: number;
  message: string;
  sentence: { from: number; to: number };
}

/** Initialisms a technical reader knows without help; spelling these out would be noise. */
const KNOWN_ACRONYMS = new Set([
  "API", "URL", "URI", "HTTP", "HTTPS", "JSON", "HTML", "CSS", "SQL", "CPU", "GPU", "RAM", "OS", "IO", "UI", "UX", "ID", "CLI", "SDK", "TCP", "UDP", "IP", "DNS", "TLS", "SSL", "XML", "YAML", "TOML", "CI", "CD", "PR", "FAQ", "USB", "PDF", "SSD", "AWS", "VM", "GC", "TL", "DR", "OK", "ASCII", "UTF", "SSH", "CDN", "REST", "CRUD", "RFC", "WASM", "ABI", "IDE", "RSS", "SEO", "UUID", "ORM", "LTS",
]);

/** Words that sound important and say little. */
const JARGON = ["leverage", "leverages", "leveraging", "utilize", "utilizes", "utilizing", "synergy", "paradigm", "seamless", "seamlessly", "cutting-edge", "best-in-class", "robust", "holistic", "game-changing", "revolutionary", "state-of-the-art"];

function sentenceAt(text: string, index: number): { from: number; to: number } {
  const sentence = splitSentences(text).find((candidate) => index >= candidate.from && index < candidate.to);
  return sentence ? { from: sentence.from, to: sentence.to } : { from: index, to: index + 1 };
}

/** An initialism is defined when the text spells it out beside the letters: "compare-and-swap (CAS)" or "CAS (compare-and-swap)". */
function isDefined(text: string, acronym: string): boolean {
  return new RegExp(`\\(${acronym}s?\\)|\\b${acronym}s?\\s*\\([A-Za-z]`).test(text);
}

function acronymIssues(text: string, known: Set<string>): ClarityIssue[] {
  const seen = new Set<string>();
  const issues: ClarityIssue[] = [];
  for (const match of text.matchAll(/(?<![\p{L}\p{N}_-])([A-Z]{2,6})s?(?![\p{L}\p{N}_-])/gu)) {
    const acronym = match[1];
    if (seen.has(acronym)) continue;
    seen.add(acronym);
    if (KNOWN_ACRONYMS.has(acronym) || known.has(acronym.toLowerCase()) || isDefined(text, acronym)) continue;
    issues.push({ kind: "acronym", from: match.index, to: match.index + acronym.length, message: `“${acronym}” is never spelled out; write it in full once`, sentence: sentenceAt(text, match.index) });
  }
  return issues;
}

function jargonIssues(text: string): ClarityIssue[] {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}-])(${JARGON.join("|")})(?![\\p{L}\\p{N}-])`, "giu");
  return [...text.matchAll(pattern)].map((match) => ({
    kind: "jargon" as const,
    from: match.index,
    to: match.index + match[0].length,
    message: `“${match[0]}” is jargon; say what it does`,
    sentence: sentenceAt(text, match.index),
  }));
}

export interface ClarityOptions extends StyleOptions {
  /** Terms the author or the glossary already defines (lower case): an initialism among them is not flagged. */
  knownTerms?: string[];
}

/** Every clarity issue in `text`, in the order they appear. */
export function clarityIssues(text: string, options: ClarityOptions = {}): ClarityIssue[] {
  const known = new Set((options.knownTerms ?? []).map((term) => term.toLowerCase()));
  const fromStyle = findStyleIssues(text, options).filter((issue): issue is StyleIssue & { kind: "long-sentence" | "passive-chain"; sentence: { from: number; to: number } } => (issue.kind === "long-sentence" || issue.kind === "passive-chain") && issue.sentence !== undefined);
  const placeholders = options.placeholders ?? [];
  const outside = (issue: ClarityIssue) => !placeholders.some((range) => issue.from < range.to && issue.to > range.from);
  return [
    ...fromStyle.map((issue) => ({ kind: issue.kind, from: issue.from, to: issue.to, message: issue.message, sentence: issue.sentence })),
    ...[...acronymIssues(text, known), ...jargonIssues(text)].filter(outside),
  ].sort((a, b) => a.from - b.from);
}

/** What a rewrite must not lose: numbers, code spans and what its links and wikilinks point at. Names are not checked here; a model that renames a person is caught by the diff the owner reads. */
export function factsIn(markdown: string): string[] {
  const facts = new Set<string>();
  for (const match of markdown.matchAll(/`[^`\n]+`/g)) facts.add(match[0]);
  for (const match of markdown.matchAll(/\]\(([^)\s]+)/g)) facts.add(match[1]);
  for (const match of markdown.matchAll(/\[\[([^\]|\n]+)/g)) facts.add(match[1]);
  const withoutCode = markdown.replace(/`[^`\n]+`/g, " ").replace(/\]\([^)]*\)/g, "] ");
  for (const match of withoutCode.matchAll(/(?<![\p{L}\p{N}.])\d[\d,.]*\d%?|(?<![\p{L}\p{N}.])\d%?/gu)) facts.add(match[0].replace(/[.,]$/, ""));
  return [...facts];
}

export type FactsCheck = { kept: true } | { kept: false; lost: string[] };

/** Whether `proposed` still holds every fact `original` has. */
export function factsKept(original: string, proposed: string): FactsCheck {
  // "40000" written as "40,000" is the same number; a live model adds the comma unasked.
  const plain = (text: string) => text.replace(/(?<=\d),(?=\d{3}(?!\d))/g, "");
  const held = plain(proposed);
  const lost = factsIn(original).filter((fact) => !held.includes(plain(fact)));
  return lost.length === 0 ? { kept: true } : { kept: false, lost };
}
