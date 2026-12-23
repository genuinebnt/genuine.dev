import type { Node } from "@tiptap/pm/model";
import type { NumberedPart } from "./askChanges";
import { diffLines } from "./codeResults";

/**
 * A code block as the ask box reads and shows it (AGENT-PLAN 70.3, board AskDrawing.html): its Markdown, a line of it as the part that is
 * asked about, and a proposal with its new lines marked.
 */

/** Line 1 of the block's Markdown opens it, so the code starts on the next. */
const OPENING = 1;

/** The block as fenced Markdown, with a fence longer than any in the code; `code` stands in for its own. */
export function fencedCode(node: Node, code = node.textContent): string {
  const longest = Math.max(2, ...[...code.matchAll(/^\s*(`{3,})/gm)].map(([, ticks]) => ticks.length));
  const fence = "`".repeat(longest + 1);
  const file = String(node.attrs.filename ?? "").replace(/["\n]/g, "");
  return [`${fence}${String(node.attrs.language ?? "")}${file ? ` filename="${file}"` : ""}`, code, fence].join("\n");
}

export const linePart = (line: number): NumberedPart => ({ id: `line-${line}`, name: `line ${line}`, line: line + OPENING });

/** The code line a part's id names, or `null` when the code has none such. */
export function lineOf(id: string | null, lines: number): number | null {
  const line = Number(/^line-(\d+)$/.exec(id ?? "")?.[1]);
  return line >= 1 && line <= lines ? line : null;
}

/** `block` with the lines a proposal wrote marked as added; `fresh` are lines of the Markdown. */
export function withAdded(block: string, fresh: ReadonlySet<string | number>): string {
  const added = [...fresh].map((line) => Number(line) - OPENING).filter((line) => line >= 1);
  return added.length === 0 ? block : block.replace("\n", ` ins="${added.join(",")}"\n`);
}

/** The block with the lines that go and the lines that come in their place, each marked. */
export function withChange(node: Node, code: string): string {
  const lines = diffLines(node.textContent, code);
  const numbers = (op: "del" | "ins") => lines.flatMap((line, index) => (line.op === op ? [index + 1] : [])).join(",");
  const marks = (["del", "ins"] as const).map((op) => (numbers(op) ? ` ${op}="${numbers(op)}"` : "")).join("");
  return fencedCode(node, lines.map((line) => line.text).join("\n")).replace("\n", `${marks}\n`);
}
