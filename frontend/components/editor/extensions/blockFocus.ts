import { Extension } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { CONTAINER_BLOCKS } from "../../../lib/editor/blockBar";
import { blockRunOf, blocksIn } from "../../../lib/editor/blockRange";

/** The top-level block the selection is in, and where it starts. */
export function selectedBlock(state: EditorState): { pos: number; index: number } | null {
  const { doc, selection } = state;
  if (doc.childCount === 0) return null;
  const $from = doc.resolve(selection.from);
  const index = Math.min($from.index(0), doc.childCount - 1);
  return { pos: $from.posAtIndex(index, 0), index };
}

const key = new PluginKey("blockFocus");

/**
 * Outlines the selected block (the board's `.ed-blk.selb`): any block selected as a node, and a container block while the
 * cursor is inside it. The block's bar names its kind. Blocks selected together are all outlined (`.ed-selr`).
 */
export const BlockFocus = Extension.create({
  name: "blockFocus",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key,
        props: {
          decorations(state) {
            const run = blockRunOf(state.selection);
            if (run) {
              return DecorationSet.create(state.doc, blocksIn(state.doc, run).map(({ from, to }) => Decoration.node(from, to, { class: "ed-selr" })));
            }
            const block = selectedBlock(state);
            if (!block) return null;
            const node = state.doc.child(block.index);
            const asNode = state.selection instanceof NodeSelection && state.selection.from === block.pos;
            if (!asNode && !CONTAINER_BLOCKS.has(node.type.name)) return null;
            return DecorationSet.create(state.doc, [
              Decoration.node(block.pos, block.pos + node.nodeSize, { class: "ed-selb" }),
            ]);
          },
        },
      }),
    ];
  },
});
