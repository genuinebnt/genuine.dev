import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { runAction } from "../../lib/actions/registry";
import type { Renderer as MarkdownRenderer } from "../../lib/editor/renderWasm";
import { withPurposes, type PurposeLine } from "../../lib/editor/purposes";
import type { ComposeTarget } from "./draftMarkdown";

/** The whole top-level blocks `target` touches. */
export function blockSpan(doc: Node, target: ComposeTarget): [number, number] {
  const $from = doc.resolve(target.from);
  const $to = doc.resolve(target.to);
  if ($from.depth < 1 || $to.depth < 1) return [target.from, target.to];
  return [$from.before(1), $to.after(1)];
}

/**
 * Writes an accepted answer into the draft: over the blocks the target covers, or at its point. `below` keeps the target and puts the
 * answer after it. `purposes` are lines for the headings the answer brings. One call is one undo step.
 */
export function applyAnswer(editor: Editor, renderer: MarkdownRenderer, target: ComposeTarget, markdown: string, where: "here" | "below" = "here", purposes: PurposeLine[] = []): void {
  const content = withPurposes(renderer.parse(markdown), purposes).content ?? [];
  const range = target.mode === "replace" && where === "below" ? { from: target.to, to: target.to } : { from: target.from, to: target.to };
  runAction("editor.putIn", { ...range, content });
}
