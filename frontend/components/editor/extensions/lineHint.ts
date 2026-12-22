import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/** Hints for a line by what holds it; a table cell and a code block need none. */
const INSIDE: Record<string, string> = {
  doc: "Write, or type / for blocks…",
  listItem: "List item",
  taskItem: "To-do",
  blockquote: "Quote",
  callout: "What the reader should notice",
  aside: "What they say",
};

/** What the empty line the caret is in says: the kind of block it is, or how to add one. */
export function lineHint({ selection }: Pick<EditorState, "selection">): string | null {
  const { $from, empty } = selection;
  const line = $from.parent;
  if (!empty || !line.isTextblock || line.content.size > 0) return null;
  if (line.type.name === "heading") return `Heading ${String(line.attrs.level)}`;
  if (line.type.name !== "paragraph") return null;
  return INSIDE[$from.node($from.depth - 1).type.name] ?? null;
}

/** Shows the hint on the line (`.is-empty`, `_editor.scss`); it is drawn over the page and never reaches the document. */
export const LineHint = Extension.create({
  name: "lineHint",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("lineHint"),
        props: {
          decorations(state) {
            const hint = lineHint(state);
            if (!hint) return null;
            const { $from } = state.selection;
            return DecorationSet.create(state.doc, [Decoration.node($from.before(), $from.after(), { class: "is-empty", "data-placeholder": hint })]);
          },
        },
      }),
    ];
  },
});
