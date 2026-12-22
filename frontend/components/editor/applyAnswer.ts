import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import type { Renderer as MarkdownRenderer } from "../../lib/editor/renderWasm";
import { withPurposes, type PurposeLine } from "../../lib/editor/purposes";
import type { ComposeTarget } from "./useComposer";

/** The top-level blocks a replacement covers, when the answer is more than inline text. */
export function blockSpan(doc: Node, target: ComposeTarget): [number, number] {
  const $from = doc.resolve(target.from);
  const $to = doc.resolve(target.to);
  if ($from.depth < 1 || $to.depth < 1) return [target.from, target.to];
  return [$from.before(1), $to.after(1)];
}

/**
 * Writes an accepted answer into the draft. A replacement inside one block that is answered with one paragraph swaps
 * only the words; anything else replaces the whole blocks the target touches. `below` keeps the target and puts the
 * answer after its block. `purposes` are lines for the headings the answer brings. One call is one undo step.
 */
export function applyAnswer(editor: Editor, renderer: MarkdownRenderer, target: ComposeTarget, markdown: string, where: "here" | "below" = "here", purposes: PurposeLine[] = []): void {
  const content = withPurposes(renderer.parse(markdown), purposes).content ?? [];
  const doc = editor.state.doc;
  const range = { from: target.from, to: target.to };
  if (target.mode === "replace" && where === "below") {
    const end = blockSpan(doc, target)[1];
    range.from = end;
    range.to = end;
  } else if (target.mode === "replace") {
    const inOneBlock = doc.resolve(target.from).depth >= 1 && doc.resolve(target.from).sameParent(doc.resolve(target.to));
    const onlyAParagraph = content.length === 1 && content[0].type === "paragraph";
    if (inOneBlock && onlyAParagraph) {
      editor.chain().focus().insertContentAt(range, content[0].content ?? []).run();
      return;
    }
    [range.from, range.to] = blockSpan(doc, target);
  }
  editor.chain().focus().insertContentAt(range, content).run();
}
