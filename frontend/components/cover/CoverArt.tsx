"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import type { CoverSpec } from "../../lib/cover/spec";

/** The drawn cover's frame before its drawing code has arrived, so the card keeps its shape. */
const Waiting = () => <span className="cov cva" aria-hidden="true" />;

// The drawings are server-rendered into the page, so a reader sees them at once; their code (every
// motif of the catalogue) loads only on pages that show a chosen cover.
const DrawnCover = dynamic(() => import("./DrawnCover"), { loading: Waiting });

/** A post's chosen cover animation. `fallback` shows instead when the motif has no drawing. */
export function CoverArt(props: { spec: CoverSpec; caption?: string | null; fallback?: ReactNode }) {
  return <DrawnCover {...props} />;
}
