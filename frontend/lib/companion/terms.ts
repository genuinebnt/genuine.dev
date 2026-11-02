import { termMatcher, type GlossaryTerm } from "../glossary";

/** The glossary terms standing in `text`, each once, in the order they appear. */
export function termsIn(text: string, terms: GlossaryTerm[]): GlossaryTerm[] {
  const matcher = termMatcher(terms);
  if (!matcher) return [];
  const byName = new Map(terms.map((t) => [t.term.toLowerCase(), t]));
  const found = new Map<string, GlossaryTerm>();
  for (const match of text.matchAll(matcher)) {
    const term = byName.get(match[0].toLowerCase());
    if (term) found.set(term.id, term);
  }
  return [...found.values()];
}
