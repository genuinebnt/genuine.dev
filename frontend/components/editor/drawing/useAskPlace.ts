"use client";

import type { Editor } from "@tiptap/react";
import { useCallback } from "react";
import type { useDrawingAsk } from "./useDrawingAsk";

type Asking = ReturnType<typeof useDrawingAsk>;

/** Puts the keyboard in the ask box that is about to open. */
export const focusAskField = (editor: Editor) =>
  requestAnimationFrame(() => editor.view.dom.querySelector<HTMLInputElement>(".fa-in input")?.focus({ preventScroll: true }));

/** Opening, pointing and closing the ask box under the block at `getPos()`, whatever kind of block it is. */
export function useAskPlace(editor: Editor, getPos: () => number | undefined, { ask, open, part }: { ask: Asking; open: boolean; part: string | null }) {
  const pick = useCallback(
    (id: string | null) => {
      const pos = getPos();
      if (pos !== undefined) editor.commands.askDrawing(pos, id);
    },
    [editor, getPos],
  );
  /** The box stays open for what it says next, wherever the cursor went while the AI was working. */
  const settle = (act: () => void) => () => {
    act();
    pick(null);
  };
  return {
    pick,
    /** A tap on a part asks about it, and a second one about the whole block again. `focus` goes on to the field. */
    tap: (id: string, focus: boolean) => {
      if (ask.phase.name !== "idle" || editor.storage.bridge.assist.unavailable !== null) return;
      pick(open && part === id ? null : id);
      if (focus) focusAskField(editor);
    },
    close: () => {
      editor.commands.closeDrawingAsk();
      editor.view.focus();
    },
    settled: { ...ask, keep: settle(ask.keep), useNew: settle(ask.useNew), discard: settle(ask.discard), stop: settle(ask.stop) },
  };
}
