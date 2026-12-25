"use client";

import { useLayoutEffect, useState } from "react";
import type { EditorSession } from "./useEditorSession";

/** The chip sits this far under the last selected line, clear of the system's own Copy / Look Up menu above it. */
const CHIP_GAP = 12;
const CHIP_INSET = 18;

/**
 * Asking about selected words or code on a touch screen (board 9, M47): one "Ask about this" chip under the selection, which opens the
 * box under the block. The long bar of the desktop tooltip would run off a 390px screen and sit under the system's own menu.
 */
export function TouchAsk({ session: { editor }, column, to, onAsk }: { session: EditorSession; column: HTMLElement | null; /** Where the selection ends. */ to: number; onAsk: () => void }) {
  const [top, setTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!column) return setTop(null);
    const end = editor.view.coordsAtPos(to);
    setTop(end.bottom - column.getBoundingClientRect().top + CHIP_GAP);
  }, [editor, column, to]);
  if (top === null) return null;
  return (
    // The page keeps the selection while the chip is pressed; focus leaving the text would clear it on a phone.
    <button type="button" className="ed-ask" style={{ top, left: CHIP_INSET }} onPointerDown={(event) => event.preventDefault()} onClick={onAsk}>
      ✦ Ask about this
    </button>
  );
}
