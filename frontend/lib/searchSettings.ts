import { authed } from "./admin/client";

/** What reader search covers and how it reads a query. Mirrors `backend/src/domain/search_settings.rs`. */
export type SearchSettings = {
  scope: { posts: boolean; wiki: boolean; til: boolean };
  synonyms: { term: string; means: string }[];
  pins: { query: string; slug: string }[];
};

export const DEFAULT_SEARCH_SETTINGS: SearchSettings = {
  scope: { posts: true, wiki: true, til: true },
  synonyms: [],
  pins: [],
};

/** One word of letters and digits: what each side of a synonym must be. */
export const isSynonymWord = (text: string): boolean => /^[\p{L}\p{N}]{1,30}$/u.test(text.trim());

export async function fetchSearchSettings(): Promise<SearchSettings> {
  const stored = (await (await authed("/api/admin/search-settings")).json()) as Partial<SearchSettings>;
  return { ...DEFAULT_SEARCH_SETTINGS, ...stored, scope: { ...DEFAULT_SEARCH_SETTINGS.scope, ...stored.scope } };
}

/** Rejects with the server's reason. */
export async function saveSearchSettings(settings: SearchSettings): Promise<void> {
  await authed("/api/admin/search-settings", { method: "PUT", body: JSON.stringify(settings) });
}
