"use client";

import { useCallback, useEffect, useRef } from "react";
import { adminGet } from "../../lib/admin/client";
import type { RevisionDetail } from "../../lib/admin/types";
import { describeChange, liveAsRevision, savingPublishes } from "../../lib/editor/workingCopy";
import { useConfirm } from "../ui/ConfirmDialog";
import type { EditorSession } from "./useEditorSession";

/**
 * The one "save" behind the buttons, ⌘S and the palette. Where saving would put changes in front of readers, it says what
 * they are about to see and asks first, with the two texts side by side one press away (`onCompare`). The live text is read
 * for that; if it cannot be read the question still comes, without the comparison.
 */
export function useSaveOrPublish(session: EditorSession, onCompare: (live: RevisionDetail, label: string) => void): () => Promise<void> {
  const confirm = useConfirm();
  // Read when called, so the key handler that holds this function never acts on an older render.
  const latest = useRef(session);
  useEffect(() => {
    latest.current = session;
  });
  const asking = useRef(false);

  return useCallback(async () => {
    // A second press while the live text loads would put the question back up after it was answered.
    if (asking.current) return;
    const { initial, markdown, fields, save, workingCopy } = latest.current;
    if (savingPublishes(fields.status, workingCopy.pending, save)) {
      asking.current = true;
      try {
        const live = await adminGet(initial.slug).catch(() => null);
        const summary = live ? describeChange(live.body_markdown, markdown()) : null;
        const go = await confirm({
          title: `Publish changes to “${fields.title || "Untitled"}”`,
          body: `${summary ? `${summary}. ` : ""}Readers see these changes as soon as you publish. Subscribers are not emailed again.`,
          confirmLabel: "Publish changes",
          cancelLabel: "Keep editing",
          look: live ? { label: "Compare with the live post", run: () => onCompare(liveAsRevision(live), "the live post") } : undefined,
        });
        if (!go) return;
      } finally {
        asking.current = false;
      }
    }
    await latest.current.persist();
  }, [confirm, onCompare]);
}
