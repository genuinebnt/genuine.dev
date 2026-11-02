/** Words to look for in an opened post, from what was typed in search. */
export function findTerms(query: string): string[] {
  const words = query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 2);
  return [...new Set(words.map(stem))].slice(0, 8);
}

/** "queues" finds "queue" and "queued": the server stems, so the page must too. */
function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 3 && word.endsWith("s")) return word.slice(0, -1);
  return word;
}

/** `[start, end)` offsets in `text` of every word that starts with a term, in reading order. */
export function findInText(text: string, terms: string[]): [number, number][] {
  if (terms.length === 0) return [];
  const escaped = terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${escaped.join("|")})[\\p{L}\\p{N}]*`, "giu");
  return [...text.matchAll(pattern)].map((match) => [match.index, match.index + match[0].length]);
}
