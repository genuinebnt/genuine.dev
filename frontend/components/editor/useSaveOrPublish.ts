"use client";

import { useCallback, useEffect, useRef } from "react";
import { adminGet } from "../../lib/admin/client";
import { describeChange, savingPublishes } from "../../lib/editor/workingCopy";
import { useConfirm } from "../ui/ConfirmDialog";
import type { EditorSession } from "./useEditorSession";

/**
 * The one "save" behind the buttons, ⌘S and the palette. Where saving would put changes in front of readers, it says what
 * they are about to see and asks first. The live text is read for that count; if it cannot be read the question still comes.
 */
export function useSaveOrPublish(session: EditorSession): () => Promise<void> {
  const confirm = useConfirm();
  // Read when called, so the key handler that holds this function never acts on an older render.
  const latest = useRef(session);
  useEffect(() => {
    latest.current = session;
  });

  return useCallback(async () => {
    const { initial, markdown, fields, save, workingCopy } = latest.current;
    if (savingPublishes(fields.status, workingCopy.pending, save)) {
      const live = await adminGet(initial.slug).catch(() => null);
      const summary = live ? describeChange(live.body_markdown, markdown()) : null;
      const go = await confirm({
        title: `Publish changes to “${fields.title || "Untitled"}”`,
        body: `${summary ? `${summary}. ` : ""}Readers see these changes as soon as you publish. Subscribers are not emailed again.`,
        confirmLabel: "Publish changes",
        cancelLabel: "Keep editing",
      });
      if (!go) return;
    }
    await latest.current.persist();
  }, [confirm]);
}
