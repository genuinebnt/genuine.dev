import { Extension, type Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { Node } from "@tiptap/pm/model";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { selectedLine, sideOf, stepTable, type Axis } from "../../../lib/editor/tableShape";

function move(editor: Editor, axis: Axis, step: "back" | "forward"): boolean {
  const { state, view } = editor;
  const line = selectedLine(state);
  if (line?.axis !== axis) return false;
  const tr = stepTable(state, line.at, axis, step);
  if (tr) view.dispatch(tr);
  // At the edge the line stays where it is; the key must not move the whole table instead.
  return true;
}

/** Marks the cells of the columns set to one side, which the document keeps on the table. */
function sides(doc: Node): DecorationSet {
  const marked: Decoration[] = [];
  doc.descendants((table, tablePos) => {
    if (table.type.name !== "table") return !table.isTextblock;
    if (table.attrs.alignments.length === 0) return false;
    table.forEach((row, rowOffset) => {
      row.forEach((cell, cellOffset, column) => {
        const side = sideOf(table, column);
        const from = tablePos + rowOffset + cellOffset + 2;
        if (side !== "left") marked.push(Decoration.node(from, from + cell.nodeSize, { "data-side": side }));
      });
    });
    return false;
  });
  return DecorationSet.create(doc, marked);
}

const key = new PluginKey<DecorationSet>("tableSides");

/** Whole rows and columns: a selected one moves with ⌥ and the arrows, and a column stands on the side it is set to. */
export const TableLines = Extension.create({
  name: "tableLines",
  // Ahead of the block keys, which move the whole table with ⌥↑ and ⌥↓.
  priority: 210,

  addKeyboardShortcuts() {
    return {
      "Alt-ArrowLeft": ({ editor }) => move(editor, "column", "back"),
      "Alt-ArrowRight": ({ editor }) => move(editor, "column", "forward"),
      "Alt-ArrowUp": ({ editor }) => move(editor, "row", "back"),
      "Alt-ArrowDown": ({ editor }) => move(editor, "row", "forward"),
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: (_, { doc }) => sides(doc),
          apply: (tr, marked) => (tr.docChanged ? sides(tr.doc) : marked),
        },
        props: { decorations: (state) => key.getState(state) },
      }),
    ];
  },
});
