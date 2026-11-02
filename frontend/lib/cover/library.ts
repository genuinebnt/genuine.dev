/**
 * The catalogue of pre-built cover animations. Each topic family has its own file in
 * `catalogue/`, listing its animations by sub-group with the concept keywords that suggestions
 * match against an article's own words. Drawing code lives beside the renderer, in
 * `components/cover/motifs/`, keyed by the same ids.
 */
import { CLOUD_CATALOGUE } from "./catalogue/cloud";
import { CONC_CATALOGUE } from "./catalogue/conc";
import { CS_CATALOGUE } from "./catalogue/cs";
import { DB_CATALOGUE } from "./catalogue/db";
import { DIST_CATALOGUE } from "./catalogue/dist";
import { RUST_CATALOGUE } from "./catalogue/rust";
import { SEC_CATALOGUE } from "./catalogue/sec";
import { SYS_CATALOGUE } from "./catalogue/sys";
import { TEST_CATALOGUE } from "./catalogue/test";
import { SYSTEMS_CATALOGUE } from "./catalogue/systems";
import { WEB_CATALOGUE } from "./catalogue/web";
import type { CoverFamily, CoverVariant } from "./catalogue/types";

export type { CoverFamily, CoverVariant } from "./catalogue/types";
export { COVER_FAMILIES, FAMILY_LABELS, variant } from "./catalogue/types";

export const COVER_LIBRARY: CoverVariant[] = [...RUST_CATALOGUE, ...DIST_CATALOGUE, ...SEC_CATALOGUE, ...DB_CATALOGUE, ...SYS_CATALOGUE, ...CLOUD_CATALOGUE, ...SYSTEMS_CATALOGUE, ...WEB_CATALOGUE, ...CS_CATALOGUE, ...CONC_CATALOGUE, ...TEST_CATALOGUE];

/** An animation id from the catalogue; checked at runtime by `parseCover`. */
export type CoverMotif = string;

export const COVER_MOTIFS: CoverMotif[] = COVER_LIBRARY.map((entry) => entry.id);

export const variantsOf = (family: CoverFamily): CoverVariant[] => COVER_LIBRARY.filter((entry) => entry.family === family);

export const groupsOf = (family: CoverFamily): string[] => [...new Set(variantsOf(family).map((entry) => entry.group))];

export const familyOf = (motif: CoverMotif): CoverFamily => COVER_LIBRARY.find((entry) => entry.id === motif)?.family ?? "sys";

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
