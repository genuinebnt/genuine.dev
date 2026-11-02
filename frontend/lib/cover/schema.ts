/**
 * A post's cover animation: a motif from a fixed library plus a seed that sets its parameters.
 *
 * The spec is the only thing stored (`metadata.cover`) and the only thing the AI layer may
 * produce, so a cover can never carry markup: `parseCover` accepts a known motif and an integer
 * seed and nothing else.
 */

import { COVER_LIBRARY, COVER_MOTIFS, RETIRED_MOTIFS, type CoverMotif } from "./library";

export type { CoverMotif };
export { COVER_MOTIFS };

export type CoverSpec = { motif: CoverMotif; seed: number };

/** What each motif draws, in the words the AI prompt and the editor panel use. */
export const MOTIF_IDEAS: Record<string, string> = Object.fromEntries(COVER_LIBRARY.map((entry) => [entry.id, entry.idea]));

const MAX_SEED = 0xffffffff;

/** The motif and seed in `value`, or `undefined` when it is anything else. */
export function parseCover(value: unknown): CoverSpec | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { motif, seed } = value as Record<string, unknown>;
  const known = COVER_MOTIFS.find((candidate) => candidate === (typeof motif === "string" ? (RETIRED_MOTIFS[motif] ?? motif) : motif));
  if (!known || typeof seed !== "number" || !Number.isInteger(seed) || seed < 0 || seed > MAX_SEED) return undefined;
  return { motif: known, seed };
}

/** FNV-1a: a stable 32-bit number for any text, so the same post always gets the same seed. */
export function hashText(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A small seeded generator (mulberry32) returning numbers in [0, 1). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
