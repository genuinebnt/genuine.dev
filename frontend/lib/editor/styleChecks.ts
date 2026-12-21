/**
 * The style layer beside Harper (AGENT-PLAN §65.2, G1 to G4): what Harper's grammar rules do not
 * say about a piece of prose. It runs on the text `extractProseWithMap` produces, so code and
 * directive arguments are already out of it, and it answers in the same text offsets Harper does,
 * so both can be underlined and mapped back to the document the same way.
 *
 * Everything here is local and deterministic. A rule that can fix its own finding says how
 * (`replacement`); one that needs wording from a model says so (`needsModel`) and the editor sends
 * only that sentence.
 */
import { isPlaceholderArtefact, type PlaceholderRange } from "./grammarMap";

export type StyleKind = "hedging" | "vague-claim" | "long-sentence" | "passive-chain" | "repeated-opening" | "consistency";

export interface StyleIssue {
  kind: StyleKind;
  /** UTF-16 offsets into the text that was checked. */
  from: number;
  to: number;
  message: string;
  /** What to put in place of `from`–`to`; an empty string deletes the words. Absent when a model has to write the fix. */
  replacement?: string;
  needsModel: boolean;
  /** The sentence a model fix would rewrite; present exactly when `needsModel` is. */
  sentence?: { from: number; to: number };
}

export interface StyleOptions {
  /** Spellings the author has settled on (glossary terms, tag names). They win over any other casing. */
  terms?: string[];
  /** Spans in the text that stand for code, so an issue touching one is dropped. */
  placeholders?: PlaceholderRange[];
}

export const LONG_SENTENCE_WORDS = 30;

/** The rules whose fix needs wording from a model: the whole-post pass sends only sentences flagged by these. */
export const MODEL_FIXED_KINDS: StyleKind[] = ["vague-claim", "long-sentence", "passive-chain", "repeated-opening"];

export const HEDGES = ["just", "simply", "obviously", "clearly", "of course", "basically", "actually", "really", "very", "quite", "trivially", "merely"];
/** "not just", "just in time" and "just as" are ordinary English, not padding. */
const HEDGE_EXCEPTION = /^(?:just in time|just-in-time|just as)\b/i;
const NOT_JUST = /\bnot\s+$/i;

const VAGUE = ["fast", "faster", "fastest", "slow", "slower", "scalable", "efficient", "performant", "lightweight", "blazing", "blazingly", "tiny", "huge", "massive", "instant", "instantly", "cheap", "expensive"];

const PASSIVE = /\b(?:is|are|was|were|be|been|being)\s+(?:\w+ed|built|made|done|given|taken|shown|written|chosen|seen|known|held|kept|run|sent)\b/gi;

/** Abbreviations whose full stop does not end a sentence. */
const ABBREVIATION = /(?:\be\.g|\bi\.e|\bvs|\betc|\bapprox|\bcf|\bFig|\bNo)\.$/i;

interface Sentence {
  from: number;
  to: number;
  text: string;
  /** The paragraph it belongs to, counted from the top. */
  paragraph: number;
}

function words(text: string): string[] {
  return text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
}

/** Splits `text` into sentences with their offsets. Paragraphs are separated by a blank line. */
export function splitSentences(text: string): Sentence[] {
  const sentences: Sentence[] = [];
  let paragraph = 0;
  let start = 0;
  const flush = (end: number) => {
    const raw = text.slice(start, end);
    const trimmed = raw.trim();
    if (trimmed) {
      const from = start + raw.indexOf(trimmed);
      sentences.push({ from, to: from + trimmed.length, text: trimmed, paragraph });
    }
  };
  for (const match of text.matchAll(/[.?!]+(?=\s)|\n\n+/g)) {
    const end = match.index + match[0].length;
    if (match[0].startsWith("\n")) {
      flush(match.index);
      paragraph += 1;
      start = end;
    } else if (!ABBREVIATION.test(text.slice(0, end))) {
      flush(end);
      start = end;
    }
  }
  flush(text.length);
  return sentences;
}

const atSentenceStart = (text: string, index: number) => /^\s*$/.test(text.slice(0, index)) || /(?:[.?!]\s+|\n\n)$/.test(text.slice(0, index));

function hedgingIssues(text: string): StyleIssue[] {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}-])(${HEDGES.map((word) => word.replace(" ", "\\s+")).join("|")})(?![\\p{L}\\p{N}-])`, "giu");
  const issues: StyleIssue[] = [];
  for (const match of text.matchAll(pattern)) {
    const end = match.index + match[0].length;
    if (HEDGE_EXCEPTION.test(text.slice(match.index)) || NOT_JUST.test(text.slice(0, match.index))) continue;
    const message = `“${match[0]}” adds no information; say it without`;
    if (atSentenceStart(text, match.index)) {
      // Removing the opening word means the next one takes the capital.
      const gap = /^\s*/.exec(text.slice(end))![0].length;
      const next = text.slice(end + gap).match(/^\p{L}/u)?.[0];
      issues.push({ kind: "hedging", from: match.index, to: end + gap + (next ? 1 : 0), message, replacement: next?.toUpperCase() ?? "", needsModel: false });
    } else {
      // Take the space before the word too, so deleting it leaves one space, not two.
      const gap = /\s*$/.exec(text.slice(0, match.index))![0].length;
      issues.push({ kind: "hedging", from: match.index - gap, to: end, message, replacement: "", needsModel: false });
    }
  }
  return issues;
}

function vagueClaimIssues(sentences: Sentence[]): StyleIssue[] {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}-])(${VAGUE.join("|")})(?![\\p{L}\\p{N}-])`, "iu");
  return sentences.flatMap((sentence): StyleIssue[] => {
    if (/\d/.test(sentence.text)) return [];
    const match = pattern.exec(sentence.text);
    if (!match) return [];
    const from = sentence.from + match.index;
    return [{ kind: "vague-claim", from, to: from + match[0].length, message: `“${match[0]}” with no number: how fast, compared with what?`, needsModel: true, sentence: { from: sentence.from, to: sentence.to } }];
  });
}

function longSentenceIssues(sentences: Sentence[]): StyleIssue[] {
  return sentences.flatMap((sentence): StyleIssue[] => {
    const count = words(sentence.text).length;
    return count > LONG_SENTENCE_WORDS ? [{ kind: "long-sentence", from: sentence.from, to: sentence.to, message: `${count} words in one sentence; consider splitting it`, needsModel: true, sentence: { from: sentence.from, to: sentence.to } }] : [];
  });
}

function passiveChainIssues(sentences: Sentence[]): StyleIssue[] {
  return sentences.flatMap((sentence): StyleIssue[] => {
    const passives = [...sentence.text.matchAll(PASSIVE)];
    return passives.length >= 2 ? [{ kind: "passive-chain", from: sentence.from, to: sentence.to, message: `${passives.length} passive verbs in one sentence; say who does what`, needsModel: true, sentence: { from: sentence.from, to: sentence.to } }] : [];
  });
}

/** Three sentences in a row that start with the same word: flags the third and any after it. */
function repeatedOpeningIssues(sentences: Sentence[]): StyleIssue[] {
  const issues: StyleIssue[] = [];
  let run = 0;
  sentences.forEach((sentence, index) => {
    const opening = words(sentence.text)[0]?.toLowerCase();
    const previous = sentences[index - 1];
    const same = previous && previous.paragraph === sentence.paragraph && opening !== undefined && opening === words(previous.text)[0]?.toLowerCase();
    run = same ? run + 1 : 1;
    if (run >= 3) {
      const word = words(sentence.text)[0];
      issues.push({ kind: "repeated-opening", from: sentence.from, to: sentence.from + word.length, message: `${run} sentences in a row start with “${word}”`, needsModel: true, sentence: { from: sentence.from, to: sentence.to } });
    }
  });
  return issues;
}

/** Spelling pairs that mean one thing; the first of each is the form we suggest when both appear. */
const VARIANTS = [
  ["email", "e-mail"],
  ["backend", "back-end", "back end"],
  ["frontend", "front-end", "front end"],
  ["open source", "open-source"],
  ["runtime", "run-time", "run time"],
] as const;

function occurrences(text: string, term: string): { from: number; to: number; text: string }[] {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
  return [...text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}-])${escaped}(?![\\p{L}\\p{N}-])`, "giu"))].map((match) => ({ from: match.index, to: match.index + match[0].length, text: match[0] }));
}

/** The same thing written two ways: a casing that differs from the author's own terms or from the one used more often, and the spelling pairs above. */
function consistencyIssues(text: string, terms: string[]): StyleIssue[] {
  const issues: StyleIssue[] = [];
  const flagged = new Set<number>();
  const push = (spot: { from: number; to: number; text: string }, preferred: string, why: string) => {
    if (spot.text === preferred || flagged.has(spot.from)) return;
    flagged.add(spot.from);
    issues.push({ kind: "consistency", from: spot.from, to: spot.to, message: `${why}: “${preferred}”`, replacement: preferred, needsModel: false });
  };

  for (const term of terms) {
    const capitalised = term.charAt(0).toUpperCase() + term.slice(1);
    for (const spot of occurrences(text, term)) {
      const justCapitalisedForTheSentence = atSentenceStart(text, spot.from) && term === term.toLowerCase() && spot.text === capitalised;
      if (!justCapitalisedForTheSentence) push(spot, term, "Your spelling is");
    }
  }

  // Words written in two casings (GitHub, Github): the less common one is the odd one out. Sentence starts are capitalised anyway.
  const casings = new Map<string, Map<string, { from: number; to: number; text: string }[]>>();
  for (const match of text.matchAll(/(?<![\p{L}\p{N}-])\p{L}[\p{L}\p{N}]{2,}(?![\p{L}\p{N}-])/gu)) {
    if (atSentenceStart(text, match.index)) continue;
    const key = match[0].toLowerCase();
    const forms = casings.get(key) ?? new Map();
    const list = forms.get(match[0]) ?? [];
    list.push({ from: match.index, to: match.index + match[0].length, text: match[0] });
    forms.set(match[0], list);
    casings.set(key, forms);
  }
  for (const forms of casings.values()) {
    if (forms.size < 2) continue;
    const ranked = [...forms.entries()].sort((a, b) => b[1].length - a[1].length);
    if (ranked[0][1].length === ranked[1][1].length) continue;
    const [common] = ranked[0];
    for (const [, spots] of ranked.slice(1)) for (const spot of spots) push(spot, common, "Written elsewhere as");
  }

  for (const variants of VARIANTS) {
    const found = variants.map((variant) => occurrences(text, variant));
    if (found.filter((spots) => spots.length).length < 2) continue;
    const preferred = variants[0];
    found.forEach((spots, index) => {
      if (index > 0) for (const spot of spots) push(spot, preferred, "Written elsewhere as");
    });
  }
  return issues;
}

/** Every style issue in `text`, in the order they appear. */
export function findStyleIssues(text: string, options: StyleOptions = {}): StyleIssue[] {
  const sentences = splitSentences(text);
  const issues = [
    ...hedgingIssues(text),
    ...vagueClaimIssues(sentences),
    ...longSentenceIssues(sentences),
    ...passiveChainIssues(sentences),
    ...repeatedOpeningIssues(sentences),
    ...consistencyIssues(text, options.terms ?? []),
  ];
  const placeholders = options.placeholders ?? [];
  return issues.filter((issue) => !isPlaceholderArtefact(issue, placeholders)).sort((a, b) => a.from - b.from || a.to - b.to);
}
