import type { CSSProperties } from "react";
import type { CoverSpec } from "../../lib/cover/spec";
import { drawingTools } from "./motifs/draw";
import { MOTIF_DRAWS } from "./motifs";
import { NATIVE_WIDE_MOTIFS } from "./motifs/cs";
import { widen } from "./motifs/wide";
import { MEASURED_BOXES } from "./motifs/fit.generated";
import { fittedViewBox, isCompact } from "./fit";

/** Secondary tints a seed can pick, so two posts with one motif differ in palette too. */
const SECONDARY_TINTS = ["var(--acc)", "var(--vio)", "var(--fnc)", "var(--grn)"];

/**
 * A post's cover animation: the chosen motif drawn from its seed, in the surrounding `--c`.
 * The drawing is fitted whole into the frame below the card's badge row, never cropped: it is a vector,
 * so it stays sharp at any size and pixel ratio. Two drawings are emitted and the frame's own shape
 * picks one (`_cover-art.scss`): the wide canvas for the wide cards, the narrow one for near-square
 * frames such as the Library grid. The motion is CSS keyframes (time-based; stilled for reduced motion)
 * and rests while off screen (`lib/loops.ts`). An id with no drawing draws nothing; `withDefaultCovers` replaces such ids.
 * A server component draws it with `PageCover`. A client component never imports it: `CoverArt` loads it on demand there, because the
 * drawings are most of a page's script and a page without covers never needs them.
 */
export default function DrawnCover({ spec, caption }: { spec: CoverSpec; caption?: string | null }) {
  const draw = MOTIF_DRAWS[spec.motif];
  if (!draw) return null;
  const native = NATIVE_WIDE_MOTIFS.has(spec.motif);
  const tint = { "--c2": SECONDARY_TINTS[spec.seed % SECONDARY_TINTS.length] } as CSSProperties;
  const measured = MEASURED_BOXES[spec.motif];
  const compact = !native && isCompact(spec.motif, measured?.narrow);
  return (
    <span className="cov cva" aria-hidden="true" data-motif={spec.motif} data-compact={compact || undefined} style={tint}>
      {!compact && <svg className="cva-wide" viewBox={fittedViewBox("wide", measured?.wide)} preserveAspectRatio="xMidYMid meet">{native ? draw(drawingTools(spec.seed)) : widen(draw(drawingTools(spec.seed)))}</svg>}
      {!native && <svg className="cva-narrow" viewBox={fittedViewBox("narrow", measured?.narrow)} preserveAspectRatio="xMidYMid meet">{draw(drawingTools(spec.seed))}</svg>}
      {caption && <em>{caption}</em>}
    </span>
  );
}
