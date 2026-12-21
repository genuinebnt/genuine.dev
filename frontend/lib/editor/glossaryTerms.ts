import { fetchGlossary, type GlossaryTerm } from "../glossary";

const FRESH_MS = 60_000;
let cached: { at: number; terms: GlossaryTerm[] } | null = null;

/** The glossary's entries, read at most once a minute: the editor's tools look terms up often and the list rarely changes. */
export async function glossaryEntries(): Promise<GlossaryTerm[]> {
  if (!cached || Date.now() - cached.at > FRESH_MS) cached = { at: Date.now(), terms: await fetchGlossary() };
  return cached.terms;
}

/** The glossary's terms as the author spelled them, which win over any other casing. */
export async function glossaryTerms(): Promise<string[]> {
  return (await glossaryEntries()).map((entry) => entry.term);
}
