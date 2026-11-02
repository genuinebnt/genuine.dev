"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import type { CoverSpec } from "../../lib/cover/schema";
import { H, TOP, WIDE, drawingTools } from "./motifs/draw";
import { MOTIF_DRAWS } from "./motifs";
import { NATIVE_WIDE_MOTIFS } from "./motifs/cs";
import { widen } from "./motifs/wide";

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
 * The drawing is fitted whole into the frame below the card's badge row (and above the caption), never
 * cropped: it is a vector, so it stays sharp at any size and pixel ratio. The motion is CSS keyframes (time-based; stilled for reduced motion in `_cover-art.scss`) and
 * pauses while off-screen.
 */
export function CoverArt({ spec, caption }: { spec: CoverSpec; caption?: string | null }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => (ref.current ? watchVisibility(ref.current) : undefined), []);
  const draw = MOTIF_DRAWS[spec.motif];
  if (!draw) return null;
  const drawn = draw(drawingTools(spec.seed));
  const tint = { "--c2": SECONDARY_TINTS[spec.seed % SECONDARY_TINTS.length] } as CSSProperties;
  return (
    <span ref={ref} className={caption ? "cov cva has-cap" : "cov cva"} aria-hidden="true" data-motif={spec.motif} style={tint}>
      <svg viewBox={`0 ${TOP} ${WIDE} ${H - 2 * TOP}`} preserveAspectRatio="xMidYMid meet">{NATIVE_WIDE_MOTIFS.has(spec.motif) ? drawn : widen(drawn)}</svg>
      {caption && <em>{caption}</em>}
    </span>
  );
}
