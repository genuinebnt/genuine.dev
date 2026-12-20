/**
 * The catalogue-checked side of a cover: the editor and the AI answer may only produce a motif the
 * catalogue lists. Stored covers are read with `parseCoverSpec` (`spec.ts`), which does not need it.
 */

import { COVER_MOTIFS } from "./library";
import { parseCoverSpec, type CoverSpec } from "./spec";

/** The cover in `value` when its motif is in the catalogue, else `undefined`. */
export function parseCover(value: unknown): CoverSpec | undefined {
  const spec = parseCoverSpec(value);
  return spec && COVER_MOTIFS.includes(spec.motif) ? spec : undefined;
}
