import type { ToolCall } from "./wire";

const FENCED_CODE = /^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1[`~]*[ \t]*$/gm;
const MERMAID_BLOCK = /^[ \t]*(:{3,})[ \t]*mermaid\b[^\n]*\n([\s\S]*?)^[ \t]*\1[ \t]*$/gm;

/** A `:::mermaid` quoted inside a code fence is an example the page shows as text, not a diagram it draws. */
function diagramsIn(markdown: string): string[] {
  return [...markdown.replace(FENCED_CODE, "").matchAll(MERMAID_BLOCK)].map((match) => match[2].trim());
}

/** The Mermaid sources a proposed call would add to a draft. What the replaced words already drew is the author's. */
export function diagramsWritten(call: Pick<ToolCall, "tool" | "args">): string[] {
  const args = (call.args ?? {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  if (call.tool === "docs.insert_block") {
    const source = text(args.body).trim();
    return text(args.directive) === "mermaid" && source ? [source] : diagramsIn(text(args.body));
  }
  if (call.tool === "docs.append_text") return diagramsIn(text(args.markdown));
  if (call.tool === "docs.replace_text") {
    const already = new Set(diagramsIn(text(args.quote)));
    return diagramsIn(text(args.replacement)).filter((source) => !already.has(source));
  }
  return [];
}
