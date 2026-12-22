import { commands, createNodeFromContent, Extension, InputRule, type Content, type Editor } from "@tiptap/core";
import { createTable, TableView } from "@tiptap/extension-table";
import { Fragment, Slice, type Node, type ResolvedPos } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { CellSelection, __pastedCells as pastedCells } from "@tiptap/pm/tables";
import { afterTableAt, linesOf } from "../../../lib/editor/tables";

/** Narrower than this a column breaks its words letter by letter, so the table scrolls sideways instead. */
export const COLUMN_MIN_WIDTH = 110;

const fitsCell = (node: Node) => node.isInline || node.type.name === "paragraph";

/** The end of the table, for `content` asked for at `$pos` that a cell there cannot hold; otherwise null, and it goes where it was asked for. */
function placeAfterTable($pos: ResolvedPos, content: Content | Node | Fragment, editor: Editor): number | null {
  const after = afterTableAt($pos);
  if (after === null) return null;
  return Fragment.from(createNodeFromContent(content, editor.schema)).content.every(fitsCell) ? null : after;
}

/** Whether some block has no words a cell could hold in its place, such as a directive or a table. */
function hasWordless(content: Fragment): boolean {
  let found = false;
  content.descendants((node) => {
    found ||= (node.isLeaf && node.isBlock && !node.isTextblock) || node.type.name === "table";
    return !found && !node.isTextblock;
  });
  return found;
}

/**
 * Keeps blocks out of table cells. A cell holds lines of text (the schema says so, because Markdown has nothing else for one),
 * and ProseMirror's answer to a block that does not fit is to cut the table in two around it. So whatever inserts a block while
 * the cursor is in a cell (the strip, the slash menu, the assistant, a paste) puts it after the table.
 */
export const TableCells = Extension.create({
  name: "tableCells",

  addCommands() {
    return {
      insertContentAt: (position, value, options) => (props) => {
        const { from, to } = typeof position === "number" ? { from: position, to: position } : position;
        const $from = props.tr.doc.resolve(from);
        const after = placeAfterTable($from, value, props.editor);
        if (after === null) return commands.insertContentAt(position, value, options)(props);
        // What the block takes the place of goes, as it would outside a table: the `/table` typed to ask for it.
        const typed = $from.sameParent(props.tr.doc.resolve(to)) ? to - from : 0;
        if (props.dispatch && typed > 0) props.tr.delete(from, to);
        return commands.insertContentAt(after - typed, value, options)(props);
      },
      insertTable:
        ({ rows = 3, cols = 3, withHeaderRow = true } = {}) =>
        ({ tr, dispatch, editor }) => {
          if (!dispatch) return true;
          const table = createTable(editor.schema, rows, cols, withHeaderRow);
          const after = afterTableAt(tr.selection.$from);
          const start = after ?? tr.selection.from;
          if (after === null) tr.replaceSelectionWith(table);
          else tr.insert(after, table);
          tr.setSelection(TextSelection.near(tr.doc.resolve(start + 1))).scrollIntoView();
          return true;
        },
    };
  },

  addInputRules() {
    return [
      // The divider's own rule would cut the table in two; in a cell three dashes stay three dashes.
      new InputRule({
        find: /^(?:---|—-|___\s|\*\*\*\s)$/,
        undoable: false,
        handler: ({ state, range, match }) => {
          if (afterTableAt(state.doc.resolve(range.from)) === null) return null;
          state.tr.insertText(match[0], range.from, range.to);
        },
      }),
    ];
  },

  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin({
        key: new PluginKey("tableCells"),
        props: {
          // The table the cursor is in, wherever it stands: it shows its cells and leaves room for its row of buttons.
          decorations({ doc, selection }) {
            const end = afterTableAt(selection.$from);
            if (end === null) return null;
            const table = doc.resolve(end).nodeBefore as Node;
            return DecorationSet.create(doc, [Decoration.node(end - table.nodeSize, end, { class: "ed-tbl-on" })]);
          },
          handlePaste(view, _event, slice) {
            const { selection, schema, tr } = view.state;
            // Copied cells fill the cells from here on, which the table's own handler does.
            if (slice.size === 0 || afterTableAt(selection.$from) === null || pastedCells(slice)) return false;
            if (slice.content.content.every(fitsCell)) return false;
            if (hasWordless(slice.content)) return editor.commands.insertContent(slice.content);
            if (selection instanceof CellSelection) return false;
            view.dispatch(tr.replaceSelection(new Slice(Fragment.from(linesOf(slice.content, schema)), 1, 1)).scrollIntoView());
            return true;
          },
        },
      }),
    ];
  },
});

/** The table in a frame that scrolls sideways. The scroller is inside the wrapper, which must not clip the selected block's kind tag. */
export class ScrollingTableView extends TableView {
  constructor(...args: ConstructorParameters<typeof TableView>) {
    super(...args);
    const scroller = document.createElement("div");
    scroller.className = "tbl-scroll";
    this.dom.replaceChildren(scroller);
    scroller.append(this.table);
  }
}
