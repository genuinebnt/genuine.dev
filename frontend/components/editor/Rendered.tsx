"use client";

import { useEffect, useMemo, useRef } from "react";
import { loadedRenderer } from "../../lib/editor/renderWasm";
import { activateRenderedDoc } from "../DocInteractive";

/** HTML the site would show for a block's Markdown, with its scripts (diagrams, maths) running. */
export function Rendered({ markdown }: { markdown: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const html = useMemo(() => loadedRenderer().render(markdown).html, [markdown]);
  useEffect(() => {
    const root = ref.current;
    return root ? activateRenderedDoc(root) : undefined;
  }, [html]);
  if (!html.trim()) return <div className="nv-render empty">Renders nothing yet</div>;
  return <div ref={ref} className="nv-render px" style={{ maxWidth: "none" }} dangerouslySetInnerHTML={{ __html: html }} />;
}
