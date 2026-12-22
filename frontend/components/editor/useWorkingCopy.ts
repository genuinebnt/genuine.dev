"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { adminDiscardWorkingCopy, adminSaveWorkingCopy, type WorkingCopyFields } from "../../lib/admin/client";
import type { SaveState } from "../../lib/editor/saveState";
import { pendingOnOpen, type Pending } from "../../lib/editor/workingCopy";

/**
 * A live post's pending changes (plan §39). While the owner edits a post that is already live, the text is autosaved to the
 * server as a working copy instead of waiting in the tab; readers keep seeing the live post until the owner saves it ("Publish
 * changes"), which closes the copy on the server. `save` is the editor's own state against the live post, which this does not
 * change: a copy autosave is not a save of the post.
 */
export function useWorkingCopy({
  slug,
  live,
  save,
  delayMs,
  paused,
  fields,
  reload,
  workingCopyAt,
}: {
  slug: string;
  /** The post is live or scheduled, so its edits go to a copy. A draft saves directly. */
  live: boolean;
  save: SaveState;
  delayMs: number;
  /** No request is useful, for example while signed out. */
  paused: boolean;
  /** The text to keep, read when the autosave fires. */
  fields: () => WorkingCopyFields;
  /** Puts the live post's text back in the editor after the copy is discarded. */
  reload: () => Promise<void>;
  workingCopyAt: string | undefined;
}) {
  const [pending, setPending] = useState<Pending | null>(() => pendingOnOpen(workingCopyAt));
  const [failed, setFailed] = useState<string | null>(null);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const fieldsRef = useRef(fields);
  useEffect(() => {
    fieldsRef.current = fields;
  });

  /** Writes the copy now; false when it did not go through. One at a time, so an older text never lands last. */
  const keep = useCallback(async (): Promise<boolean> => {
    while (inFlight.current) await inFlight.current;
    const sent = adminSaveWorkingCopy(slug, fieldsRef.current()).then(
      (copy) => {
        setPending({ at: Date.parse(copy.updated_at) || Date.now() });
        setFailed(null);
        return true;
      },
      (error) => {
        setFailed(error instanceof Error ? error.message : "Couldn't keep your changes");
        return false;
      },
    );
    inFlight.current = sent;
    try {
      return await sent;
    } finally {
      if (inFlight.current === sent) inFlight.current = null;
    }
  }, [slug]);

  // Every edit restarts the wait, so the copy is written once typing pauses, as a draft's autosave is.
  useEffect(() => {
    if (!live || paused || save.kind !== "dirty") return;
    const timer = window.setTimeout(() => void keep(), delayMs);
    return () => window.clearTimeout(timer);
  }, [live, paused, save, delayMs, keep]);

  // The owner's own save of the post closed the copy on the server.
  useEffect(() => {
    if (save.kind === "saved" && save.at !== null) setPending(null);
  }, [save]);

  /** "Discard changes": the pending text is set aside on the server and the editor shows the live post again. */
  const discard = useCallback(async () => {
    await adminDiscardWorkingCopy(slug);
    setPending(null);
    await reload();
  }, [slug, reload]);

  return { pending, failed, discard, keep };
}
