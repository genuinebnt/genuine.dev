"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { CoverSpec } from "../../lib/cover/spec";
import { drawingTools } from "./motifs/draw";
import { MOTIF_DRAWS } from "./motifs";
import { NATIVE_WIDE_MOTIFS } from "./motifs/cs";
import { widen } from "./motifs/wide";
import { MEASURED_BOXES } from "./motifs/fit.generated";
import { fittedViewBox, isCompact } from "./fit";

/** Secondary tints a seed can pick, so two posts with one motif differ in palette too. */
const SECONDARY_TINTS = ["var(--acc)", "var(--vio)", "var(--fnc)", "var(--grn)"];

let visibility: IntersectionObserver | null = null;
const watched = new WeakMap<Element, true>();

/** One shared observer pauses covers that are scrolled out of view (`data-off`). */
function watchVisibility(element: Element) {
  visibility ??= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) entry.target.removeAttribute("data-off");
      else entry.target.setAttribute("data-off", "");
    }
  });
  visibility.observe(element);
  watched.set(element, true);
  return () => {
    visibility?.unobserve(element);
    watched.delete(element);
  };
}

/**
 * A post's cover animation: the chosen motif drawn from its seed, in the surrounding `--c`.
 * The drawing is fitted whole into the frame below the card's badge row, never cropped: it is a vector,
 * so it stays sharp at any size and pixel ratio. Two drawings are emitted and the frame's own shape
 * picks one (`_cover-art.scss`): the wide canvas for the wide cards, the narrow one for near-square
 * frames such as the Library grid. The motion is CSS keyframes (time-based; stilled for reduced motion)
 * and pauses while off-screen. `fallback` shows when the motif has no drawing (a stored id the catalogue dropped).
 * Not imported directly by pages: `CoverArt` loads this module on demand, because the drawings are most of a
 * page's script and a page without a chosen cover never needs them.
 */
export default function DrawnCover({ spec, caption, fallback = null }: { spec: CoverSpec; caption?: string | null; fallback?: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => (ref.current ? watchVisibility(ref.current) : undefined), []);
  const draw = MOTIF_DRAWS[spec.motif];
  if (!draw) return fallback;
  const native = NATIVE_WIDE_MOTIFS.has(spec.motif);
  const tint = { "--c2": SECONDARY_TINTS[spec.seed % SECONDARY_TINTS.length] } as CSSProperties;
  const measured = MEASURED_BOXES[spec.motif];
  const compact = !native && isCompact(spec.motif, measured?.narrow);
  return (
    <span ref={ref} className="cov cva" aria-hidden="true" data-motif={spec.motif} data-compact={compact || undefined} style={tint}>
      {!compact && <svg className="cva-wide" viewBox={fittedViewBox("wide", measured?.wide)} preserveAspectRatio="xMidYMid meet">{native ? draw(drawingTools(spec.seed)) : widen(draw(drawingTools(spec.seed)))}</svg>}
      {!native && <svg className="cva-narrow" viewBox={fittedViewBox("narrow", measured?.narrow)} preserveAspectRatio="xMidYMid meet">{draw(drawingTools(spec.seed))}</svg>}
      {caption && <em>{caption}</em>}
    </span>
  );
}
