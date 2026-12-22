/**
 * The author's measured voice and the drift rule (AGENT-PLAN §65.2 G1, §44 "voice fingerprint"). Posts the author wrote are
 * measured in the browser: how long their sentences run, what grade they read at, how often they write in the first person
 * and how many words are hedges. Only those numbers and the posts' addresses are kept, never the text. A paragraph in the
 * draft that sits far outside the author's own spread is flagged. No React and no editor; nothing here calls a model.
 */
import { fleschKincaid } from "./readability";
import { HEDGES, splitSentences } from "./styleChecks";

/** A paragraph needs this much text before its average sentence and grade mean anything. */
export const MIN_PARAGRAPH_WORDS = 40;
export const MIN_PARAGRAPH_SENTENCES = 3;
/** Fewer posts than this is an anecdote, not a voice: drift stays off until the sample has them. */
export const MIN_SAMPLE_POSTS = 3;
export const MIN_SAMPLE_PARAGRAPHS = 20;

/** A paragraph is flagged when it is this many spreads from the author's usual, and by at least the floor below. */
const SPREADS = 2;
const MIN_SPREAD_WORDS = 3;
const MIN_SPREAD_GRADE = 1.5;

const words = (text: string) => text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];

const FIRST_PERSON = /^(?:i|i'm|i’m|i've|i’ve|i'll|i’ll|i'd|i’d|me|my|mine|myself|we|we're|we’re|we've|we’ve|us|our|ours|ourselves)$/i;
const HEDGE_WORDS = new Set(HEDGES.filter((hedge) => !hedge.includes(" ")));

/** What one paragraph measures: the words and sentences it has, its average sentence and its reading grade. */
export type ParagraphMeasure = { words: number; sentences: number; sentenceLength: number; grade: number; firstPerson: number; hedges: number };

/** Measures a paragraph of prose, or `null` when it is too short to tell anything. */
export function measureParagraph(text: string): ParagraphMeasure | null {
  const all = words(text);
  const sentences = splitSentences(text);
  if (all.length < MIN_PARAGRAPH_WORDS || sentences.length < MIN_PARAGRAPH_SENTENCES) return null;
  const grade = fleschKincaid(text, MIN_PARAGRAPH_WORDS);
  if (grade === null) return null;
  return {
    words: all.length,
    sentences: sentences.length,
    sentenceLength: all.length / sentences.length,
    grade,
    firstPerson: all.filter((word) => FIRST_PERSON.test(word)).length,
    hedges: all.filter((word) => HEDGE_WORDS.has(word.toLowerCase())).length,
  };
}

/** The plain paragraphs of Markdown: no code, headings, tables or directive fences, links as their text, inline code as a stand-in word. */
export function proseFromMarkdown(markdown: string): string[] {
  const withoutFences = markdown.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, "");
  return withoutFences
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split("\n")
        .filter((line) => !/^\s*(?:#{1,6}\s|\|.*\||:::|[-*_]{3,}\s*$)/.test(line))
        .map((line) => line.replace(/^\s*(?:>\s?|[-*+]\s+|\d+[.)]\s+)/, ""))
        .join(" "),
    )
    .map((text) =>
      text
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/`[^`]*`/g, "code")
        .replace(/<[^>]+>/g, "")
        .replace(/[*_]{1,3}([^*_]+)[*_]{1,3}/g, "$1")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);
}

/** The numbers kept from the author's posts. `spread` is the standard deviation across paragraphs, the unit drift is judged in. */
export type VoiceSample = {
  version: 1;
  /** Addresses of the posts it was built from, so "Measure again" can read them again. */
  posts: string[];
  words: number;
  paragraphs: number;
  sentenceLength: { mean: number; spread: number };
  grade: { mean: number; spread: number };
  /** Per 100 words. */
  firstPerson: number;
  hedges: number;
  measuredAt: string;
};

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const spreadOf = (values: number[]) => {
  const centre = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - centre) ** 2)));
};

/** Builds a voice sample from the posts' paragraphs (`bodies` maps a post's address to its prose paragraphs). `null` when nothing was long enough to measure. */
export function buildVoiceSample(bodies: Record<string, string[]>, measuredAt: string): VoiceSample | null {
  const measures = Object.values(bodies).flatMap((paragraphs) => paragraphs.flatMap((text) => measureParagraph(text) ?? []));
  if (measures.length === 0) return null;
  const totalWords = measures.reduce((sum, measure) => sum + measure.words, 0);
  const per100 = (key: "firstPerson" | "hedges") => (measures.reduce((sum, measure) => sum + measure[key], 0) / totalWords) * 100;
  const lengths = measures.map((measure) => measure.sentenceLength);
  const grades = measures.map((measure) => measure.grade);
  return {
    version: 1,
    posts: Object.keys(bodies),
    words: totalWords,
    paragraphs: measures.length,
    sentenceLength: { mean: mean(lengths), spread: spreadOf(lengths) },
    grade: { mean: mean(grades), spread: spreadOf(grades) },
    firstPerson: per100("firstPerson"),
    hedges: per100("hedges"),
    measuredAt,
  };
}

/** Whether the sample is large enough for drift to mean anything. */
export function sampleIsUsable(sample: VoiceSample | null): sample is VoiceSample {
  return sample !== null && sample.posts.length >= MIN_SAMPLE_POSTS && sample.paragraphs >= MIN_SAMPLE_PARAGRAPHS;
}

/** A paragraph of the draft that sits outside the author's usual, with the sentence the board's row shows. */
export type Drift = { index: number; sentenceLength: number; grade: number; usualLength: number; usualGrade: number; message: string };

/** `±` with a floor under the spread: an author who writes very evenly is not flagged for a one-word difference. */
const spreadWithFloor = (spread: number, floor: number) => Math.max(spread, floor / SPREADS);

/**
 * The paragraphs of the draft (`paragraphs`, in order) that drift from `sample`: an average sentence length or a grade more than two
 * spreads from the author's usual and by more than a visible amount. A paragraph too short to measure is never flagged.
 */
export function findDrift(paragraphs: string[], sample: VoiceSample): Drift[] {
  const lengthSpread = spreadWithFloor(sample.sentenceLength.spread, MIN_SPREAD_WORDS);
  const gradeSpread = spreadWithFloor(sample.grade.spread, MIN_SPREAD_GRADE);
  return paragraphs.flatMap((text, index): Drift[] => {
    const measure = measureParagraph(text);
    if (!measure) return [];
    const lengthOff = Math.abs(measure.sentenceLength - sample.sentenceLength.mean) > SPREADS * lengthSpread;
    const gradeOff = Math.abs(measure.grade - sample.grade.mean) > SPREADS * gradeSpread;
    if (!lengthOff && !gradeOff) return [];
    const sentenceLength = Math.round(measure.sentenceLength);
    const grade = Math.round(measure.grade);
    return [
      {
        index,
        sentenceLength,
        grade,
        usualLength: Math.round(sample.sentenceLength.mean),
        usualGrade: Math.round(sample.grade.mean),
        message: `averages ${sentenceLength}-word sentences and grade ${grade}; your usual is ${usual(sample)}`,
      },
    ];
  });
}

/** "17 ± 6 and 9 ± 1": the author's usual sentence length and grade, as the Checks row and Settings card print them. */
export function usual(sample: VoiceSample): string {
  const pair = (figure: { mean: number; spread: number }) => `${Math.round(figure.mean)} ± ${Math.max(1, Math.round(figure.spread))}`;
  return `${pair(sample.sentenceLength)} and ${pair(sample.grade)}`;
}

/** The author's habits as one line a model can follow. */
export function voiceInWords(sample: VoiceSample): string {
  const { mean: length, spread } = sample.sentenceLength;
  const per100 = (figure: number) => (figure < 0.5 ? "almost no" : `about ${Math.round(figure)}`);
  return `sentences of ${Math.max(1, Math.round(length - spread))} to ${Math.round(length + spread)} words, reading grade ${Math.round(sample.grade.mean)}, ${per100(sample.firstPerson)} first-person words and ${per100(sample.hedges)} hedges in every 100`;
}

const SAMPLE_KEY = "voice-sample";
const DRIFT_KEY = "voice-drift-on";

/** The sample kept in this browser, or `null` when there is none or it cannot be read. */
export function readVoiceSample(): VoiceSample | null {
  try {
    const stored = JSON.parse(localStorage.getItem(SAMPLE_KEY) ?? "null") as VoiceSample | null;
    return stored && stored.version === 1 ? stored : null;
  } catch {
    return null;
  }
}

export function writeVoiceSample(sample: VoiceSample | null): void {
  try {
    if (sample) localStorage.setItem(SAMPLE_KEY, JSON.stringify(sample));
    else localStorage.removeItem(SAMPLE_KEY);
  } catch {
    // Private mode: the sample lasts until the page is reloaded, which is acceptable.
  }
}

/** The "Drift from my voice" switch; off until the author turns it on, and ignored while there is no usable sample. */
export function voiceDriftOn(): boolean {
  try {
    return localStorage.getItem(DRIFT_KEY) === "1";
  } catch {
    return false;
  }
}

export function setVoiceDrift(on: boolean): void {
  try {
    localStorage.setItem(DRIFT_KEY, on ? "1" : "0");
  } catch {
    // Private mode: as above.
  }
}

/** The sample to judge a draft against, or `null` when the rule is off or the sample is too small. */
export function activeVoiceSample(): VoiceSample | null {
  const sample = readVoiceSample();
  return voiceDriftOn() && sampleIsUsable(sample) ? sample : null;
}
