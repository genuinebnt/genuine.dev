import { parseCoverSpec } from "../../lib/cover/spec";
import DrawnCover from "./DrawnCover";

/**
 * A post's cover drawn by the server, for a page that shows only a few: the drawing is part of the page's own HTML, so it is there with
 * the first of it and brings no script. Only for server components; a client component uses `PostCover`.
 */
export function PageCover({ metadata }: { metadata?: Record<string, unknown> }) {
  const spec = parseCoverSpec(metadata?.cover);
  return spec ? <DrawnCover spec={spec} /> : null;
}
