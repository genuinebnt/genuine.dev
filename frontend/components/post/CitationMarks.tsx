"use client";

import { useLayoutEffect, type RefObject } from "react";
import { placeCitationMarks, type Citation } from "../../lib/citationDom";

/**
 * The small [n] after each sentence a reference is tied to (R3). Rendered after the article's own
 * enhancements, so it reads the text they leave; renders nothing itself.
 */
export function CitationMarks({ rootRef, html, citations }: { rootRef: RefObject<HTMLElement | null>; html: string; citations: Citation[] }) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || citations.length === 0) return;
    return placeCitationMarks(root, citations).undo;
    // `html` is a dependency because the article's text is replaced when it changes.
  }, [rootRef, html, citations]);
  return null;
}
