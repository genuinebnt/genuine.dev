import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useRef } from "react";
import { trackRange, type TrackedRange } from "./extensions/aiSuggestion";

/**
 * Where a range of the draft is now, for a card that stays open while the author writes on: the range it was opened with is
 * followed through every edit until the card closes.
 */
export function useHeldRange(editor: Editor | null, from: number, to: number = from): () => ReturnType<TrackedRange["now"]> {
  const held = useRef<TrackedRange | null>(null);
  useEffect(() => {
    if (!editor) return;
    const range = trackRange(editor, { from, to });
    held.current = range;
    return () => {
      held.current = null;
      range.release();
    };
  }, [editor, from, to]);
  return useCallback(() => held.current?.now() ?? { from, to, changed: false }, [from, to]);
}
