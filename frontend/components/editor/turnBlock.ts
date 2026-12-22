import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { runAction } from "../../lib/actions/registry";
import type { TurnTarget } from "../../lib/editor/turnTargets";
import type { EditorSession } from "./useEditorSession";

const CONTAINERS = new Set(["callout", "aside", "blockquote"]);
const LIST_NAMES = { bulletList: "bullet", orderedList: "ordered", taskList: "task" } as const;

/** Turns the top-level block at `pos` into `target`; the Block tab and the block menu share it. */
export function turnBlock(editor: Editor, renderer: EditorSession["renderer"], pos: number, target: TurnTarget): void {
  const node = editor.state.doc.nodeAt(pos);
  if (!node) return;
  const range = { from: pos, to: pos + node.nodeSize };

  if (CONTAINERS.has(node.type.name)) {
    const title = String(node.attrs.title ?? "");
    if (target === "paragraph") {
      editor.chain().focus().insertContentAt(range, node.content.toJSON() ?? []).run();
    } else if (target === "details") {
      // A toggle is a `:::details` directive, edited as source: write the content out once.
      const inner = renderer.serialize(editor.schema.topNodeType.create(null, node.content));
      const source = `:::details "${title.replace(/"/g, "'") || "Details"}"\n${inner.trim()}\n:::`;
      editor.chain().focus().insertContentAt(range, renderer.parse(source).content ?? []).run();
    } else if (target === "aside" || target === "quote") {
      const type = editor.schema.nodes[target === "quote" ? "blockquote" : "aside"];
      editor
        .chain()
        .focus()
        .command(({ tr }) => {
          tr.setNodeMarkup(pos, type, target === "aside" ? { avatar: "", title } : null);
          return true;
        })
        .run();
    }
    return;
  }

  // The style and list actions work on the cursor's block, so put the cursor in this one.
  editor.commands.command(({ tr }) => {
    tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 1)));
    return true;
  });
  if (target === "bulletList" || target === "orderedList" || target === "taskList") void runAction("editor.toggleList", { list: LIST_NAMES[target] });
  else if (target !== "aside" && target !== "details") void runAction("editor.setBlockStyle", { style: target });
}
