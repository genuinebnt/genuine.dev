import { plural } from "./plural";
import { featureIsOn } from "./siteFeatures";
import { askApi } from "./speed/answers";

/** One glossary term (`GET /api/glossary`), with how many published posts use it. */
export type GlossaryTerm = { id: string; term: string; definition: string; used_in: number };

/** The glossary A to Z; empty when the API is unreachable, like the other listings. */
export async function fetchGlossary(): Promise<GlossaryTerm[]> {
  try {
    return await fetchGlossaryOrThrow();
  } catch {
    return [];
  }
}

/** Like `fetchGlossary`, but a failed fetch throws: the owner's own list must not say "No terms yet" about terms it could not read. */
export async function fetchGlossaryOrThrow(): Promise<GlossaryTerm[]> {
  const res = await askApi("/api/glossary");
  if (!res.ok) throw new Error("The server did not hand the terms over. Try again in a moment.");
  return (await res.json()) as GlossaryTerm[];
}

/** A published post that uses a term, with its first sentence that does (`GET /api/glossary/appearances`). */
export type Appearance = { slug: string; title: string; topic: string; excerpt: { before: string; matched: string; after: string } | null };
/** By term id, newest post first. */
export type Appearances = Record<string, Appearance[]>;

export async function fetchAppearances(): Promise<Appearances> {
  try {
    const res = await askApi("/api/glossary/appearances");
    return res.ok ? ((await res.json()) as Appearances) : {};
  } catch {
    return {};
  }
}

/**
 * The terms worth reading next to `term`: ones its definition mentions or that mention it,
 * then ones that turn up in the same posts. At most `limit`, closest first.
 */
export function relatedTerms(term: GlossaryTerm, terms: GlossaryTerm[], appearances: Appearances, limit = 3): GlossaryTerm[] {
  const posts = new Set((appearances[term.id] ?? []).map((use) => use.slug));
  const mentions = (text: string, name: string) => termMatcher([{ term: name }])?.test(text) ?? false;
  return terms
    .filter((other) => other.id !== term.id)
    .map((other) => {
      const shared = (appearances[other.id] ?? []).filter((use) => posts.has(use.slug)).length;
      const named = mentions(term.definition, other.term) || mentions(other.definition, term.term);
      // A mention outranks any number of shared posts.
      return { other, score: (named ? 1000 : 0) + shared };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.other.term.localeCompare(b.other.term, "en"))
    .slice(0, limit)
    .map((entry) => entry.other);
}

/** Terms whose name or definition holds every word of `query`, order kept. */
export function filterTerms(terms: GlossaryTerm[], query: string): GlossaryTerm[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return terms.filter((entry) => {
    const text = `${entry.term} ${entry.definition}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** The A–Z page's section for one initial; terms that don't start with a letter share `#`. */
export type GlossaryLetter = { letter: string; terms: GlossaryTerm[] };

export function glossaryLetters(terms: GlossaryTerm[]): GlossaryLetter[] {
  const byLetter = new Map<string, GlossaryTerm[]>();
  for (const term of terms) {
    const first = term.term.charAt(0).toUpperCase();
    const letter = /\p{L}/u.test(first) ? first : "#";
    byLetter.set(letter, [...(byLetter.get(letter) ?? []), term]);
  }
  return [...byLetter.entries()]
    .sort(([a], [b]) => (a === "#" ? 1 : b === "#" ? -1 : a.localeCompare(b, "en")))
    .map(([letter, group]) => ({ letter, terms: group }));
}

/** "used in 6 posts". */
export function usedInLabel(count: number): string {
  return `used in ${plural(count, "post")}`;
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Finds any of the terms standing alone in prose, case aside. Longest terms go first so
 * "memory order" wins over "memory"; null when there are no terms to find.
 */
export function termMatcher(terms: { term: string }[]): RegExp | null {
  if (terms.length === 0) return null;
  const alternatives = terms
    .map((entry) => entry.term)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}_])(${alternatives})(?![\\p{L}\\p{N}_])`, "giu");
}

/** A stretch of text: plain, or a glossary term as the reader wrote it. */
export type TextPart = { text: string; term?: string };

/**
 * Splits `text` into plain stretches and the first appearance of each term; `seen` carries
 * the terms already marked earlier on the page, so each is underlined once.
 */
export function splitByTerms(text: string, matcher: RegExp, seen: Set<string>): TextPart[] {
  const parts: TextPart[] = [];
  let from = 0;
  for (const match of text.matchAll(matcher)) {
    const key = match[0].toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (match.index > from) parts.push({ text: text.slice(from, match.index) });
    parts.push({ text: match[0], term: key });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}

// One copy per visit: the glossary only changes when the owner edits it.
let glossaryOnce: Promise<GlossaryTerm[]> | null = null;
export const loadGlossary = () => {
  // Switched off in Settings → Features and words: no dotted terms, no "define" in the selection bar.
  if (!featureIsOn("glossary")) return Promise.resolve([]);
  return (glossaryOnce ??= fetchGlossary());
};

/** The glossary entry a selected stretch of text names exactly, ignoring case and surrounding space. */
export function termForSelection(terms: GlossaryTerm[], selection: string): GlossaryTerm | null {
  const wanted = selection.trim().toLowerCase();
  return wanted ? (terms.find((entry) => entry.term.toLowerCase() === wanted) ?? null) : null;
}
