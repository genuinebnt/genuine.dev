import { authed } from "./client";

/** A glossary term found in a published page, waiting for the owner's yes. Mirrors a `glossary_term` proposal. */
export type TermSuggestion = {
  id: string;
  /** The page it was found on, and that page's title. */
  slug: string;
  page: string;
  term: string;
  definition: string;
  /** The page's own sentence that uses the term. */
  quote: string;
  /** Set when this would replace the definition of a term already in the glossary. */
  replaces: string | null;
};

type Proposal = { id: string; kind: string; slug: string; payload: Record<string, unknown> };

/** The waiting proposals that are glossary terms, oldest first so the list stays put as more arrive. */
export function termSuggestionsOf(proposals: Proposal[]): TermSuggestion[] {
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  return proposals
    .filter((proposal) => proposal.kind === "glossary_term")
    .map(({ id, slug, payload }) => ({
      id,
      slug,
      page: text(payload.page),
      term: text(payload.term),
      definition: text(payload.definition),
      quote: text(payload.quote),
      replaces: text(payload.replaces) || null,
    }))
    .reverse();
}

export async function listTermSuggestions(): Promise<TermSuggestion[]> {
  const res = await authed("/api/admin/agent/proposals");
  return res.ok ? termSuggestionsOf((await res.json()) as Proposal[]) : [];
}
