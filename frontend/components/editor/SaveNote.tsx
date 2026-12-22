"use client";

import type { CSSProperties } from "react";
import { useNowEvery } from "../../hooks/useNowEvery";
import { runAction } from "../../lib/actions/registry";
import { describeSaveState } from "../../lib/editor/saveState";
import { describePending } from "../../lib/editor/workingCopy";
import type { EditorSession } from "./useEditorSession";

/**
 * Why the text is not on the server, and what tries again: the save of the document, or the autosave of a live post's pending
 * changes, which is only ever tried again as itself, never by publishing.
 */
export function saveTrouble({ save, fields, workingCopy }: EditorSession): { message: string; again: () => void } | null {
  if (save.kind === "failed") return { message: save.message, again: () => void runAction("editor.save") };
  if (fields.status !== "draft" && workingCopy.failed) return { message: workingCopy.failed.message, again: () => void workingCopy.keep() };
  return null;
}

/** Whether the text is safe on the server. A failed save turns red, says why on hover, and offers Retry. */
export function SaveNote({ session }: { session: EditorSession }) {
  const { save, fields, workingCopy, unsaved } = session;
  const now = useNowEvery(4000);
  const pending = fields.status !== "draft" ? workingCopy.pending : null;
  const trouble = saveTrouble(session);
  const text = trouble ? "Not saved" : pending ? describePending(pending, now) : describeSaveState(save, now);
  const colour = trouble ? "var(--bad)" : unsaved ? "var(--warn)" : "var(--grn)";
  return (
    <>
      <span className={`ed-saved${trouble ? " failed" : ""}`} role="status" style={{ "--c": colour } as CSSProperties} data-tip={trouble?.message ?? text}>
        <span className="tx">{text}</span>
      </span>
      {trouble && (
        <button className="k-btn xs" type="button" onClick={trouble.again}>
          Retry
        </button>
      )}
    </>
  );
}
