"use client";

import { useEffect, useState } from "react";
import { isLayerOpen } from "../../lib/leaveMotion";
import { SaveNote } from "./SaveNote";
import type { EditorSession } from "./useEditorSession";

/** Whether a menu or dialog is open over the page: Escape is for it, not for Zen. */
const isCovered = () => isLayerOpen(".ed-pop, [role=dialog], [role=menu]");

/**
 * Zen's only bar (EditorRoom board, section 1): whether the text is saved, how long it is, and the way out. It fades while
 * words are being typed, and comes back when the pointer moves or a save fails.
 */
export function ZenBar({ session, onLeave }: { session: EditorSession; onLeave: () => void }) {
  const [typing, setTyping] = useState(false);
  const failed = session.save.kind === "failed";
  const { editor } = session;

  // ProseMirror keeps every Escape pressed in the text, so the editor passes on the ones nothing in it wanted.
  useEffect(() => {
    if (!editor) return;
    editor.storage.bridge.escape = () => {
      if (isCovered()) return false;
      onLeave();
      return true;
    };
    return () => {
      editor.storage.bridge.escape = () => false;
    };
  }, [editor, onLeave]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !isCovered()) onLeave();
      else if (!event.metaKey && !event.ctrlKey && event.key !== "Tab") setTyping(true);
    };
    const onPointer = () => setTyping(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointermove", onPointer);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [onLeave]);

  return (
    <div className={`ed-zen${typing && !failed ? " away" : ""}`}>
      <SaveNote session={session} />
      <span>{session.stats.words.toLocaleString()} words</span>
      <button className="k-btn ghost xs" type="button" onClick={onLeave} aria-label="Leave Zen">
        Esc
      </button>
    </div>
  );
}
