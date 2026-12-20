/**
 * The stored shape of a post's cover animation: a motif id plus a seed that sets its parameters.
 *
 * Kept free of the catalogue (`library.ts`, tens of kilobytes of labels and keywords) so the public
 * pages that only draw a stored cover never ship it. The editor and the AI answer check an id against
 * the catalogue with `parseCover` (`schema.ts`).
 */

/** An animation id from the catalogue. */
export type CoverMotif = string;

export type CoverSpec = { motif: CoverMotif; seed: number };

/**
 * Animations that were removed as near-duplicates of another, mapped to the one that replaced
 * them, so a post that pinned an old id keeps a cover instead of falling back to its topic's.
 */
export const RETIRED_MOTIFS: Record<string, CoverMotif> = {
  "devops-branches": "tip-git-branch",
  "rust-branch": "tip-git-branch",
  "cloud-cdn": "cache-cdn",
  "web-load-balancer": "cloud-load-balancer",
  "micro-token-bucket": "web-rate-limit",
  "sys-http-multiplexing": "web-http-versions",
  "dist-mesh": "dist-gossip",
  "sec-hash": "hash-avalanche",
};

const MAX_SEED = 0xffffffff;
/** What an id can be made of; with `seed` an integer, a cover can never carry markup. */
const MOTIF_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * The cover in a stored value, or `undefined` when it is anything else. Whether the id names a
 * drawing is the renderer's to decide: an id with no drawing shows the topic's animation instead.
 */
export function parseCoverSpec(value: unknown): CoverSpec | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { motif, seed } = value as Record<string, unknown>;
  if (typeof motif !== "string" || !MOTIF_ID.test(motif)) return undefined;
  if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 0 || seed > MAX_SEED) return undefined;
  return { motif: RETIRED_MOTIFS[motif] ?? motif, seed };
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
