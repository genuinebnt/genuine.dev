import { authed } from "./client";

/** An idea the site proposes from what readers asked: the card the Ideas lane ends with (board 28, M284). */
export type IdeaSuggestion = { title: string; topic: string | null; note: string; askers: number };

/** The most-read post Home does not feature yet. */
export type FeaturedSuggestion = { slug: string; title: string; views: number };

export type Suggestions = { ideas: IdeaSuggestion[]; featured: FeaturedSuggestion | null };

export const noSuggestions: Suggestions = { ideas: [], featured: null };

/** Read from what readers did, not written by a model, so asking costs nothing. */
export async function getSuggestions(): Promise<Suggestions> {
  return (await (await authed("/api/admin/suggestions")).json()) as Suggestions;
}

/** "from 3 reader questions · tap to add", the grey line under an idea's title. */
export function ideaSource(suggestion: IdeaSuggestion): string {
  return `from ${suggestion.askers} reader questions · tap to add`;
}

/** "most read in 30 d · 128 views · tap to add", the grey line under a post that could be featured. */
export function featuredSource(suggestion: FeaturedSuggestion): string {
  return `most read in 30 d · ${suggestion.views.toLocaleString("en")} views · tap to add`;
}
