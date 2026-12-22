"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { highlightLines, languageFor } from "../../../lib/codeProject/highlight";
import { withAdded } from "../../../lib/editor/askCode";
import { blockBody } from "../../../lib/editor/askLines";
import { loadedRenderer } from "../../../lib/editor/renderWasm";

/** A code block as a proposal leaves it, with the lines it wrote marked as added and coloured like the live one it stands in for. */
export function ProposedCode({ block, fresh, language }: { block: string; fresh: ReadonlySet<string | number>; language: string }) {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => loadedRenderer().render(withAdded(block, fresh)).html, [block, fresh]);
  // The renderer in the browser writes code without colours.
  useLayoutEffect(() => {
    const coloured = highlightLines(blockBody(block), languageFor("", language));
    host.current?.querySelectorAll(".ln > .tx").forEach((line, index) => {
      if (coloured[index]) line.innerHTML = coloured[index];
    });
  }, [html, block, language]);
  return <div ref={host} className="fa-code" contentEditable={false} dangerouslySetInnerHTML={{ __html: html }} />;
}
