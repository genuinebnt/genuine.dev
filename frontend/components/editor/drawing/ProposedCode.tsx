"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { highlightLines, languageFor } from "../../../lib/codeProject/highlight";
import { blockBody } from "../../../lib/editor/askLines";
import { loadedRenderer } from "../../../lib/editor/renderWasm";

/** A code block as a proposal leaves it, its lines marked in the fence (`ins=`, `del=`) and coloured like the live one it stands in for. */
export function ProposedCode({ block, language }: { block: string; language: string }) {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => loadedRenderer().render(block).html, [block]);
  // The renderer in the browser writes code without colours.
  useLayoutEffect(() => {
    const coloured = highlightLines(blockBody(block), languageFor("", language));
    host.current?.querySelectorAll(".ln > .tx").forEach((line, index) => {
      if (coloured[index]) line.innerHTML = coloured[index];
    });
  }, [html, block, language]);
  return <div ref={host} className="fa-code" contentEditable={false} dangerouslySetInnerHTML={{ __html: html }} />;
}
