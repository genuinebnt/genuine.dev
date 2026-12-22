import { Extension, type Editor, type JSONContent } from "@tiptap/core";
import { Selection, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { runAction } from "../../../lib/actions/registry";
import { blockRunOf, selectBlocks, targetBlocks } from "../../../lib/editor/blockRange";
import { duplicateItem, moveItem } from "../../../lib/editor/listItems";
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

function moveBlocks(state: EditorState, tr: Transaction, direction: -1 | 1): boolean {
  const run = targetBlocks(state);
  if (!run) return false;
  const target = direction === -1 ? run.first - 1 : run.last + 1;
  if (target < 0 || target >= state.doc.childCount) return false;
  const moved = state.doc.slice(run.from, run.to).content;
  const neighbour = state.doc.child(target).nodeSize;
  const insertAt = run.from + direction * neighbour;
  tr.delete(run.from, run.to).insert(insertAt, moved);
  if (blockRunOf(state.selection)) tr.setSelection(selectBlocks(tr.doc, run.first + direction, run.last + direction));
  else tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(insertAt + state.selection.from - run.from, tr.doc.content.size))));
  return true;
}

/** Runs a list item command on the editor's state; says whether the caret was in an item it could act on. */
function onItem({ state, view }: Editor, act: (state: EditorState, tr: Transaction) => boolean): boolean {
  const { tr } = state;
  if (!act(state, tr)) return false;
  if (tr.docChanged) view.dispatch(tr.scrollIntoView());
  return true;
}

/** Whole-block editing, on one block or on every block of a block selection: the Block tab's actions and their shortcuts (⌘D, ⌥↑, ⌥↓). */
export const BlockCommands = Extension.create({
  name: "blockCommands",

  addCommands() {
    return {
      duplicateBlock:
        () =>
        ({ state, tr, dispatch }) => {
          const run = targetBlocks(state);
          if (!run) return false;
          if (!dispatch) return true;
          tr.insert(run.to, state.doc.slice(run.from, run.to).content);
          // The copies are what is worked on next, as with a duplicated block selected whole.
          const count = run.last - run.first + 1;
          if (blockRunOf(state.selection)) tr.setSelection(selectBlocks(tr.doc, run.first + count, run.last + count));
          return true;
        },
      moveBlock:
        (direction) =>
        ({ state, tr, dispatch }) =>
          dispatch ? moveBlocks(state, tr, direction) : targetBlocks(state) !== null,
      deleteBlock:
        () =>
        ({ state, tr, dispatch }) => {
          const run = targetBlocks(state);
          if (!run) return false;
          if (!dispatch) return true;
          tr.delete(run.from, run.to);
          if (blockRunOf(state.selection)) tr.setSelection(Selection.near(tr.doc.resolve(Math.min(run.from, tr.doc.content.size))));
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
      Escape: ({ editor }) =>
        blockRunOf(editor.state.selection) !== null && editor.commands.command(({ tr }) => (tr.setSelection(Selection.near(tr.selection.$from)), true)),
      // In a list these act on the item; with the whole list selected, or anywhere else, on the block.
      "Mod-d": ({ editor }) => onItem(editor, duplicateItem) || runAction("editor.duplicateBlock").ok,
      "Alt-ArrowUp": ({ editor }) => onItem(editor, (state, tr) => moveItem(state, tr, -1)) || runAction("editor.moveBlock", { direction: "up" }).ok,
      "Alt-ArrowDown": ({ editor }) => onItem(editor, (state, tr) => moveItem(state, tr, 1)) || runAction("editor.moveBlock", { direction: "down" }).ok,
    };
  },
});
