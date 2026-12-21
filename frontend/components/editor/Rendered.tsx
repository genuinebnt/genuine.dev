"use client";

import { useEffect, useMemo, useRef } from "react";
import { loadedRenderer } from "../../lib/editor/renderWasm";
import { activateRenderedDoc } from "../DocInteractive";

/**
 * HTML the site would show for a block's Markdown, with its scripts (diagrams, maths) running.
 * `interactive` lets the block's own controls be used in place; by default the preview ignores the pointer,
 * so a click anywhere on it selects the block.
 */
export function Rendered({ markdown, interactive = false }: { markdown: string; interactive?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const html = useMemo(() => loadedRenderer().render(markdown).html, [markdown]);
  useEffect(() => {
    const root = ref.current;
    return root ? activateRenderedDoc(root) : undefined;
  }, [html]);
  if (!html.trim()) return <div className="nv-render empty">Renders nothing yet</div>;
  return <div ref={ref} className={`nv-render px${interactive ? " live" : ""}`} style={{ maxWidth: "none" }} dangerouslySetInnerHTML={{ __html: html }} />;
}
