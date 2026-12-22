import { parseCoverSpec } from "../../lib/cover/spec";
import { CoverArt } from "./CoverArt";

/**
 * A post's cover animation, from `metadata.cover`: the author's choice, or the drawing
 * `withDefaultCovers` picked where the posts were fetched.
 */
export function PostCover({ metadata, caption }: { metadata?: Record<string, unknown>; caption?: string | null }) {
  const spec = parseCoverSpec(metadata?.cover);
  return spec ? <CoverArt spec={spec} caption={caption} /> : null;
}
