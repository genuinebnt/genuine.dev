"use client";

import dynamic from "next/dynamic";
import type { CoverSpec } from "../../lib/cover/spec";

/** The drawn cover's frame before its drawing code has arrived, so the card keeps its shape. */
const Waiting = () => <span className="cov cva" aria-hidden="true" />;

// The drawings are server-rendered into the page, so a reader sees them at once; their code (every
// motif of the catalogue) loads only on pages that show a cover.
const DrawnCover = dynamic(() => import("./DrawnCover"), { loading: Waiting });

/** A post's cover animation. */
export function CoverArt(props: { spec: CoverSpec; caption?: string | null }) {
  return <DrawnCover {...props} />;
}
