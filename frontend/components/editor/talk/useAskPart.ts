"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import type { AskedPart } from "../../../lib/editor/askBlock";
import { openAt, openBlock, type Open } from "../extensions/itemTalks";
import { focusField } from "./focusField";

const partOf = (open: Open | null, blocks: number) => (open && blocks === 1 ? (open.part?.id ?? null) : null);

/** Whether the box of the block at `getPos()` is open, and pointing at a part of the block for it. */
export function useAskPart(editor: Editor, getPos: () => number | undefined) {
  const { open, part } = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const now = openAt(e.state, getPos());
      return { open: now !== null, part: partOf(now, now?.item.blocks.length ?? 0) };
    },
  });
  return {
    open,
    /** The id of the part it is about. */
    part,
    /** A tap on a part asks about it, and a second one about the whole block again. `focus` goes on to the field. */
    tap: (tapped: AskedPart, focus: boolean) => {
      const pos = getPos();
      if (pos === undefined || editor.storage.bridge.assist.unavailable !== null) return;
      if (openBlock(editor, pos, { part: part === tapped.id ? null : tapped }) && focus) focusField(editor);
    },
  };
}
