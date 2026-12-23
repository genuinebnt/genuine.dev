import type { JSONContent } from "@tiptap/core";
import { DAY_MS } from "../dates";

/**
 * The suggestions waiting in a draft, kept in this browser so a reload does not throw away an answer that was paid for.
 * A suggestion is kept with the words it is over and is put back only where those words still are.
 */
export type KeptRewrite = {
  from: number;
  to: number;
  /** The words in the range now, by which it is found again. */
  current: string;
  /** The words the suggestion was made for; different from `current` once the author has edited them. */
  original: string;
  content: JSONContent[];
  kind: string;
  instruction?: string;
  tweaks: string[];
  warning?: string;
  cutAs?: string;
};

type KeptDraft = { savedAt: number; rewrites: KeptRewrite[] };

const STORAGE_KEY = "editor-waiting-rewrites";
const KEEP_MS = 7 * DAY_MS;
const MAX_DRAFTS = 20;

/** Every draft's kept suggestions that are not too old, by slug. */
export function parseKept(stored: string | null, now: number): Record<string, KeptDraft> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored ?? "{}");
  } catch {
    return {};
  }
  if (typeof parsed !== "object" || parsed === null) return {};
  const fresh = Object.entries(parsed as Record<string, Partial<KeptDraft>>).filter(
    (entry): entry is [string, KeptDraft] => Array.isArray(entry[1]?.rewrites) && typeof entry[1].savedAt === "number" && entry[1].savedAt > now - KEEP_MS,
  );
  return Object.fromEntries(fresh);
}

/** `kept` with `slug`'s suggestions replaced; a draft with none is dropped, and only the newest drafts stay. */
export function withKept(kept: Record<string, KeptDraft>, slug: string, rewrites: KeptRewrite[], now: number): Record<string, KeptDraft> {
  const others = Object.entries(kept).filter(([name]) => name !== slug);
  const all = rewrites.length > 0 ? [...others, [slug, { savedAt: now, rewrites }] as const] : others;
  return Object.fromEntries(all.sort((a, b) => b[1].savedAt - a[1].savedAt).slice(0, MAX_DRAFTS));
}

export function readKeptRewrites(slug: string): KeptRewrite[] {
  try {
    return parseKept(localStorage.getItem(STORAGE_KEY), Date.now())[slug]?.rewrites ?? [];
  } catch {
    // Storage blocked: suggestions last for this visit only.
    return [];
  }
}

export function keepRewrites(slug: string, rewrites: KeptRewrite[]): void {
  try {
    const now = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(withKept(parseKept(localStorage.getItem(STORAGE_KEY), now), slug, rewrites, now)));
  } catch {
    // Storage blocked or full: suggestions last for this visit only.
  }
}
