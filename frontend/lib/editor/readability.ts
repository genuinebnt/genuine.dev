/** Syllables in an English word, by the usual vowel-group count with the silent final "e" dropped. Close enough for a grade. */
export function syllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const groups = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

/** Enough prose for a grade to mean something; below this the check stays silent. */
export const MIN_WORDS_FOR_GRADE = 120;

/** The unrounded Flesch–Kincaid grade of `text`, or null when it has fewer than `minWords` words. A paragraph is measured with a small minimum; the post's grade needs more text to mean anything. */
export function fleschKincaid(text: string, minWords: number): number | null {
  const sentences = text.split(/(?<=[.!?])\s+/).filter((sentence) => /[a-z]/i.test(sentence));
  const words = text.split(/\s+/).filter((word) => /[a-z]/i.test(word));
  if (words.length < minWords || sentences.length === 0) return null;
  const syllableCount = words.reduce((sum, word) => sum + syllables(word), 0);
  return 0.39 * (words.length / sentences.length) + 11.8 * (syllableCount / words.length) - 15.59;
}

/** The Flesch–Kincaid grade of some prose (the school year it takes to read it comfortably), or null when there is too little text. */
export function readingGrade(text: string): number | null {
  const grade = fleschKincaid(text, MIN_WORDS_FOR_GRADE);
  return grade === null ? null : Math.max(1, Math.round(grade));
}

/** A word typed twice in a row ("the the"), if the text has one. Case is ignored; numbers and one-letter words are not. */
export function repeatedWord(text: string): string | null {
  const match = /(?:^|[^\p{L}'])(\p{L}[\p{L}']+)\s+\1(?![\p{L}'])/iu.exec(text);
  return match ? match[1] : null;
}
