"use client";

import { useEffect, useRef } from "react";
import type { MadeUp } from "../../lib/editor/madeUp";
import { Rendered } from "./Rendered";

const compact = (text: string | null) => (text ?? "").replace(/\s+/g, "").toLowerCase();

/** Marks what in `root` says one of `labels`: the innermost element that holds all of it, for a label can be broken over lines. */
function mark(root: HTMLElement, labels: ReadonlySet<string>) {
  for (const element of root.querySelectorAll<HTMLElement | SVGElement>("svg text, svg foreignObject *, td, th, .timeline *, .chart *")) {
    const says = labels.has(compact(element.textContent)) && ![...element.children].some((child) => compact(child.textContent) === compact(element.textContent));
    // Only a change is written, or the observer would see its own work for ever.
    if (says !== element.hasAttribute("data-made-up")) element.toggleAttribute("data-made-up", says);
  }
}

/** A proposed picture as the post would show it, with what is in it but not in the text marked. */
export function MarkedPicture({ block, madeUp }: { block: string; madeUp: readonly MadeUp[] }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const shown = root.current;
    if (!shown || madeUp.length === 0) return;
    const labels = new Set(madeUp.map(({ label }) => compact(label)));
    mark(shown, labels);
    // Mermaid draws a moment after the block is on the page, and again when the theme changes.
    const watcher = new MutationObserver(() => mark(shown, labels));
    watcher.observe(shown, { childList: true, subtree: true });
    return () => watcher.disconnect();
  }, [block, madeUp]);
  return (
    <div ref={root} className="ag-pic">
      {/* Its own buttons would answer for a block that is not in the post yet; the box around it still scrolls. */}
      <div inert>
        <Rendered proposed markdown={block} />
      </div>
    </div>
  );
}
