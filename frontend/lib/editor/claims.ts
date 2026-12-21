/**
 * Claims in the draft: the renderer (Rust, `render::claims`) finds the sentences that state a figure, a date, a version,
 * a quotation or "studies show", and says which address each one cites. This file puts them back in the block they came
 * from and words what is missing. Whether a claim is true is checked against the page it cites (`claimVerdicts.ts`).
 */

import type { ClaimKind, ExtractedClaim } from "./renderWasm";

/** The reader's name for each kind, as the notes and the claims card say it. */
export const CLAIM_LABEL: Record<ClaimKind, string> = {
  number: "Figure",
  date: "Date",
  version: "Version",
  study: "Study",
  quote: "Quote",
  absolute: "Absolute",
};

const squash = (text: string) => text.replace(/\s+/g, " ").trim();

/** The claims whose sentence is in this block's text, in reading order. */
export function claimsInBlock(blockText: string, claims: ExtractedClaim[]): ExtractedClaim[] {
  const haystack = squash(blockText);
  return claims.filter((claim) => haystack.includes(squash(claim.text)));
}

/** A claim that cites nothing: no link in its sentence, and no single link in its paragraph. */
export const isUnsourced = (claim: ExtractedClaim) => claim.cited.length === 0;

/** The words of the note under an unsourced claim. */
export function unsourcedNote(claim: ExtractedClaim): { title: string; detail: string } {
  const quoted = claim.text.length > 90 ? `${claim.text.slice(0, 90)}…` : claim.text;
  switch (claim.kind) {
    case "quote":
      return { title: "Quote without a source", detail: `“${quoted}” names no link to where it was said` };
    case "study":
      return { title: "Claim about studies without a source", detail: `“${quoted}” does not say which study` };
    case "version":
      return { title: "Version without a source", detail: `“${quoted}” has no link beside it` };
    case "date":
      return { title: "Date without a source", detail: `“${quoted}” has no link beside it` };
    default:
      return { title: "Claim without a source", detail: `“${quoted}” has no link beside it` };
  }
}

/** A short, stable key for a claim: the sentence and its kind, so a verdict stays with it while the draft changes around it. */
export function claimKey(claim: ExtractedClaim): string {
  let hash = 0x811c9dc5;
  const text = `${claim.kind}|${squash(claim.text).toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, " ").trim()}`;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
