import { Extension, type JSONContent } from "@tiptap/core";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { runAction } from "../../../lib/actions/registry";
import { selectedBlock } from "./blockFocus";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    blockCommands: {
      duplicateBlock: () => ReturnType;
      moveBlock: (direction: -1 | 1) => ReturnType;
      deleteBlock: () => ReturnType;
      /** Replaces the selected block with content read from Markdown (a "turn into"). */
      replaceBlock: (content: JSONContent[]) => ReturnType;
    };
  }
}

function moveBlock(state: EditorState, tr: Transaction, direction: -1 | 1): boolean {
  const block = selectedBlock(state);
  if (!block) return false;
  const target = block.index + direction;
  if (target < 0 || target >= state.doc.childCount) return false;
  const node = state.doc.child(block.index);
  const neighbour = state.doc.child(target);
  const offset = state.selection.from - block.pos;
  tr.delete(block.pos, block.pos + node.nodeSize);
  const insertAt = direction === -1 ? block.pos - neighbour.nodeSize : block.pos + neighbour.nodeSize;
  tr.insert(insertAt, node);
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(insertAt + offset, tr.doc.content.size))));
  return true;
}

/** Whole-block editing: the Block tab's actions and their shortcuts (⌘D, ⌥↑, ⌥↓). */
export const BlockCommands = Extension.create({
  name: "blockCommands",

  addCommands() {
    return {
      duplicateBlock:
        () =>
        ({ state, tr, dispatch }) => {
          const block = selectedBlock(state);
          if (!block) return false;
          const node = state.doc.child(block.index);
          if (dispatch) tr.insert(block.pos + node.nodeSize, node.copy(node.content));
          return true;
        },
      moveBlock:
        (direction) =>
        ({ state, tr, dispatch }) =>
          dispatch ? moveBlock(state, tr, direction) : selectedBlock(state) !== null,
      deleteBlock:
        () =>
        ({ state, tr, dispatch }) => {
          const block = selectedBlock(state);
          if (!block) return false;
          if (dispatch) tr.delete(block.pos, block.pos + state.doc.child(block.index).nodeSize);
          return true;
        },
      replaceBlock:
        (content) =>
        ({ state, chain }) => {
          const block = selectedBlock(state);
          if (!block) return false;
          const node = state.doc.child(block.index);
          return chain().insertContentAt({ from: block.pos, to: block.pos + node.nodeSize }, content).run();
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-d": () => runAction("editor.duplicateBlock").ok,
      "Alt-ArrowUp": () => runAction("editor.moveBlock", { direction: "up" }).ok,
      "Alt-ArrowDown": () => runAction("editor.moveBlock", { direction: "down" }).ok,
    };
  },
});
