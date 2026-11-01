/**
 * Type-ahead over titles and tags, in the browser (docs/redesign IMPLEMENTATION §4.8).
 *
 * A trigram inverted index from each trigram to the distinct words containing it. A
 * query's words find their candidate words through the postings, then each candidate
 * is scored: an exact or prefix match first, then a small edit distance (a typo), then
 * trigram (Dice) similarity. Every query word has to match something in an entry.
 * At a few hundred entries this is well under a millisecond per keystroke.
 */

export type Field = "title" | "tag";

export type TypeaheadEntry = { id: string; title: string; tags: string[] };

export type TypeaheadHit = { id: string; field: Field; score: number };

/** Lowercase with accents stripped, so "Café" and "cafe" are the same word. */
export function normalize(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

/** The words of a text: runs of letters and digits. */
export function wordsOf(text: string): string[] {
  return normalize(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Trigrams padded as pg_trgm pads them (two spaces before, one after), so a word's start weighs more. */
export function trigrams(word: string): Set<string> {
  const padded = `  ${word} `;
  const grams = new Set<string>();
  for (let i = 0; i + 3 <= padded.length; i++) grams.add(padded.slice(i, i + 3));
  return grams;
}

function dice(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const gram of a) if (b.has(gram)) shared++;
  return (2 * shared) / (a.size + b.size);
}

/** Levenshtein distance, or `max + 1` as soon as it must exceed `max`. */
export function boundedEditDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      rowMin = Math.min(rowMin, current[j]);
    }
    if (rowMin > max) return max + 1;
    previous = current;
  }
  return Math.min(previous[b.length], max + 1);
}

/** Typos allowed in a word this long: none in short words, where one edit is a different word. */
function typoBudget(length: number): number {
  return length >= 8 ? 2 : length >= 4 ? 1 : 0;
}

const MIN_SIMILARITY = 0.5;

/** How well a typed word matches an indexed word, 0 for not at all. */
export function wordScore(typed: string, word: string): number {
  if (word === typed) return 1;
  if (word.startsWith(typed)) return 0.9;
  const budget = typoBudget(typed.length);
  if (budget > 0) {
    if (boundedEditDistance(typed, word, budget) <= budget) return 0.75;
    // A typo in a word that is still being typed: compare against the word's start.
    if (boundedEditDistance(typed, word.slice(0, typed.length), budget) <= budget) return 0.7;
  }
  const similarity = dice(trigrams(typed), trigrams(word));
  return similarity >= MIN_SIMILARITY ? similarity * 0.8 : 0;
}

type Occurrence = { entry: number; field: Field };

export class TypeaheadIndex {
  private readonly entries: TypeaheadEntry[];
  private readonly words: string[] = [];
  private readonly occurrences: Occurrence[][] = [];
  private readonly postings = new Map<string, number[]>();

  constructor(entries: TypeaheadEntry[]) {
    this.entries = entries;
    const wordIds = new Map<string, number>();
    const add = (word: string, occurrence: Occurrence) => {
      let id = wordIds.get(word);
      if (id === undefined) {
        id = this.words.length;
        wordIds.set(word, id);
        this.words.push(word);
        this.occurrences.push([]);
        for (const gram of trigrams(word)) {
          const posting = this.postings.get(gram);
          if (posting) posting.push(id);
          else this.postings.set(gram, [id]);
        }
      }
      this.occurrences[id].push(occurrence);
    };
    entries.forEach((entry, index) => {
      for (const word of wordsOf(entry.title)) add(word, { entry: index, field: "title" });
      for (const tag of entry.tags) for (const word of wordsOf(tag)) add(word, { entry: index, field: "tag" });
    });
  }

  /** Entries matching every typed word, best first. */
  search(query: string, limit = 20): TypeaheadHit[] {
    const typedWords = wordsOf(query);
    if (typedWords.length === 0) return [];

    // Per entry: the best score each typed word reached, and in which field.
    const best = new Map<number, { score: number; field: Field }[]>();
    typedWords.forEach((typed, position) => {
      const candidates = new Set<number>();
      for (const gram of trigrams(typed)) for (const id of this.postings.get(gram) ?? []) candidates.add(id);
      for (const id of candidates) {
        const score = wordScore(typed, this.words[id]);
        if (score === 0) continue;
        for (const { entry, field } of this.occurrences[id]) {
          const scores = best.get(entry) ?? [];
          const previous = scores[position];
          // A title match outranks an equally good tag match.
          if (!previous || score > previous.score || (score === previous.score && field === "title")) {
            scores[position] = { score, field };
          }
          best.set(entry, scores);
        }
      }
    });

    const phrase = normalize(query.trim());
    const hits: TypeaheadHit[] = [];
    for (const [entry, scores] of best) {
      const matched = scores.filter(Boolean);
      if (matched.length < typedWords.length) continue;
      const titleScore = matched.reduce((sum, s) => sum + (s.field === "title" ? s.score : 0), 0);
      const tagScore = matched.reduce((sum, s) => sum + (s.field === "tag" ? s.score : 0), 0);
      let score = (titleScore + tagScore) / typedWords.length;
      // The whole query, as typed, inside the title.
      if (phrase.length > 0 && normalize(this.entries[entry].title).includes(phrase)) score += 0.2;
      hits.push({ id: this.entries[entry].id, field: titleScore >= tagScore ? "title" : "tag", score });
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, limit);
  }
}
