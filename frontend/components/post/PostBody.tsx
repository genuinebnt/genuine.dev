"use client";

import { useEffect, useRef } from "react";
import { activateRenderedDoc, highlightCodeLineFromHash } from "../DocInteractive";
import { LinkPreview } from "./LinkPreview";

/**
 * The rendered article in the reading column, with its interactive parts switched on:
 * code copy, players, notes, heading anchors, diagrams, math and link previews.
 */
export function PostBody({ lede, html }: { lede: string | null; html: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const deactivate = activateRenderedDoc(root);
    // `#L12` links to a line of code.
    highlightCodeLineFromHash();
    window.addEventListener("hashchange", highlightCodeLineFromHash);
    return () => {
      deactivate();
      window.removeEventListener("hashchange", highlightCodeLineFromHash);
    };
  }, [html]);

  return (
    <div className="px">
      {lede && <p className="px-lede">{lede}</p>}
      <div ref={ref} className="px-body" dangerouslySetInnerHTML={{ __html: html }} />
      <LinkPreview rootRef={ref} />
    </div>
  );
}
