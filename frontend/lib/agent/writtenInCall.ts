import { toySource, toysIn } from "../toy/written";
import type { ToolCall } from "./wire";

const FENCED_CODE = /^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1[`~]*[ \t]*$/gm;
const MERMAID_BLOCK = /^[ \t]*(:{3,})[ \t]*mermaid\b[^\n]*\n([\s\S]*?)^[ \t]*\1[ \t]*$/gm;

/** A kind of block the server cannot judge, and how its source is read. */
type Kind = { directive: string; /** The sources in a stretch of Markdown. */ within: (markdown: string) => string[]; /** The source in the body of one such block. */ of: (body: string) => string };

const DIAGRAM: Kind = {
  directive: "mermaid",
  // A `:::mermaid` quoted inside a code fence is an example the page shows as text, not a diagram it draws.
  within: (markdown) => [...markdown.replace(FENCED_CODE, "").matchAll(MERMAID_BLOCK)].map((match) => match[2].trim()),
  of: (body) => body.trim(),
};

const TOY: Kind = { directive: "toy", within: toysIn, of: toySource };

/** The sources of one kind that a proposed call would add to a draft. What the replaced words already held is the author's. */
function written(call: Pick<ToolCall, "tool" | "args">, { directive, within, of }: Kind): string[] {
  const args = (call.args ?? {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  if (call.tool === "docs.insert_block") {
    if (text(args.directive) !== directive) return within(text(args.body));
    const source = of(text(args.body));
    return source ? [source] : [];
  }
  if (call.tool === "docs.append_text") return within(text(args.markdown));
  if (call.tool === "docs.replace_text") {
    const already = new Set(within(text(args.quote)));
    return within(text(args.replacement)).filter((source) => !already.has(source));
  }
  return [];
}

export const diagramsWritten = (call: Pick<ToolCall, "tool" | "args">): string[] => written(call, DIAGRAM);
export const toysWritten = (call: Pick<ToolCall, "tool" | "args">): string[] => written(call, TOY);
