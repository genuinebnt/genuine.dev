"use client";

import type { CSSProperties } from "react";
import { useNowEvery } from "../../hooks/useNowEvery";
import { describeSaveState, hasUnsavedChanges } from "../../lib/editor/saveState";
import { describePending } from "../../lib/editor/workingCopy";
import type { EditorSession } from "./useEditorSession";

/** Whether the text is safe on the server. A failed save turns red, says why on hover, and offers Retry. */
export function SaveNote({ session }: { session: EditorSession }) {
  const { save, fields, workingCopy, persist } = session;
  const now = useNowEvery(4000);
  const pending = fields.status !== "draft" ? workingCopy.pending : null;
  const failed = save.kind === "failed";
  const text = !failed && pending ? describePending(pending, now) : describeSaveState(save, now);
  const colour = failed ? "var(--bad)" : hasUnsavedChanges(save) ? "var(--warn)" : "var(--grn)";
  return (
    <>
      <span className={`ed-saved${failed ? " failed" : ""}`} role="status" style={{ "--c": colour } as CSSProperties} data-tip={failed ? save.message : text}>
        <span className="tx">{text}</span>
      </span>
      {failed && (
        <button className="k-btn xs" type="button" onClick={() => void persist()}>
          Retry
        </button>
      )}
    </>
  );
}
