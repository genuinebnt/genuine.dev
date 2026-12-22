"use client";

import type { JSONContent } from "@tiptap/core";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { loadedRenderer } from "../../lib/editor/renderWasm";
import { withheldMedia } from "../../lib/editor/withheldMedia";
import { activateRenderedDoc } from "../DocInteractive";

/**
 * HTML the site would show for a block's Markdown, with its scripts (diagrams, maths) running.
 * `interactive` lets the block's own controls be used in place; by default the preview ignores the pointer,
 * so a click anywhere on it selects the block. `proposed` is for text the owner has not taken yet: it fetches nothing from other sites.
 */
export function Rendered({ markdown, interactive = false, proposed = false }: { markdown: string; interactive?: boolean; proposed?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const html = useMemo(() => {
    const { html } = loadedRenderer().render(markdown);
    return proposed ? withheldMedia(html) : html;
  }, [markdown, proposed]);
  useEffect(() => {
    const root = ref.current;
    return root ? activateRenderedDoc(root) : undefined;
  }, [html]);
  if (!html.trim()) return <div className="nv-render empty">Renders nothing yet</div>;
  return <div ref={ref} className={`nv-render px${interactive ? " live" : ""}`} style={{ maxWidth: "none" }} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** The tag each inline mark is shown with; a link is only underlined, so the text can sit inside a button. */
const MARK_TAGS: Record<string, "code" | "strong" | "em" | "s" | "u"> = { code: "code", bold: "strong", italic: "em", strike: "s", link: "u" };

/** An answer's words with their code, bold and italics shown as such instead of as Markdown signs. */
export function InlineMarkdown({ markdown }: { markdown: string }) {
  const blocks = useMemo(() => loadedRenderer().parse(markdown).content ?? [], [markdown]);
  return blocks.flatMap((block) => block.content ?? []).map((node, index) => <span key={index}>{marked(node)}</span>);
}

const marked = (node: JSONContent): ReactNode =>
  (node.marks ?? []).reduce<ReactNode>((shown, { type }) => {
    const Tag = MARK_TAGS[type];
    return Tag ? <Tag>{shown}</Tag> : shown;
  }, node.text ?? " ");
