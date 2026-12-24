"use client";

import { useEditorState } from "@tiptap/react";
import type { Editor } from "@tiptap/core";
import { describeBlock } from "../../lib/editor/blocks";
import { blockRunOf, blocksLabel, countOf } from "../../lib/editor/blockRange";
import { selectedBlock } from "./extensions/blockFocus";

/**
 * The selected block, for the status bar: "Block: Callout · warn". It changes with every step of the selection, so it reads
 * the editor itself instead of having the whole workspace drawn again.
 */
export function BlockWhere({ editor }: { editor: Editor | null }) {
  return useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return "";
      const run = blockRunOf(e.state.selection);
      if (run && countOf(run) > 1) return `${blocksLabel(countOf(run))} selected`;
      const block = selectedBlock(e.state);
      if (!block) return "";
      const { name, detail } = describeBlock(e.state.doc.child(block.index));
      return `Block: ${name}${detail ? ` · ${detail}` : ""}`;
    },
  });
}
