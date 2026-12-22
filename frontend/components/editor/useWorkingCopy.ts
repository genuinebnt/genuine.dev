"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { adminDiscardWorkingCopy, adminSaveWorkingCopy, adminWorkingCopy, ApiRequestError, editedElsewhere, failureReason, type WorkingCopyFields } from "../../lib/admin/client";
import { isConnectionDown, isNetworkError, markConnectionDown, subscribeConnection } from "../../lib/connection";
import { hasUnsavedChanges, isRetryableStatus, retryDelay, type SaveState } from "../../lib/editor/saveState";
import type { SavedElsewhere } from "../../lib/editor/elsewhere";
import type { SaveQueue } from "./useSaveQueue";

/** Why the last autosave of the pending changes did not go through. `attempt` counts the failures in a row; `retry` as in `SaveState`. */
type Failure = { message: string; retry: boolean; attempt: number };

/**
 * A live post's pending changes (plan §39). While the owner edits a post that is already live, the text is autosaved to the
 * server as a working copy instead of waiting in the tab; readers keep seeing the live post until the owner saves it ("Publish
 * changes"), which closes the copy on the server. `save` is the editor's own state against the live post, which this does not
 * change: a copy autosave is not a save of the post. `kept` says which of those states the server's copy already holds.
 */
export function useWorkingCopy({
  slug,
  live,
  save,
  saveNow,
  queue,
  delayMs,
  paused,
  fields,
  base,
  opened,
  onKept,
}: {
  slug: string;
  /** The post is live or scheduled, so its edits go to a copy. A draft saves directly. */
  live: boolean;
  save: SaveState;
  /** The same state, read when a write starts. */
  saveNow: RefObject<SaveState>;
  queue: SaveQueue;
  delayMs: number;
  /** No request is useful, for example while signed out. */
  paused: boolean;
  /** The text to keep, read when the autosave fires. */
  fields: () => WorkingCopyFields;
  /** The live version the text was written against. */
  base: RefObject<string | null>;
  /** The version of the copy the editor opened with, when there was one. */
  opened: string | undefined;
  /** The server holds everything that was typed. */
  onKept: () => void;
}) {
  /** The copy as this editor last read or wrote it. */
  const [version, setVersion] = useState<string | null>(opened ?? null);
  const held = useRef(version);
  const hold = useCallback((next: string | null) => {
    held.current = next;
    setVersion(next);
  }, []);
  /** Names this editor's own writes, so one whose answer was lost is not taken for another device's. */
  const [writer] = useState(() => crypto.randomUUID());
  const [kept, setKept] = useState<SaveState | null>(null);
  const [failed, setFailed] = useState<Failure | null>(null);
  const [elsewhere, setElsewhere] = useState<SavedElsewhere | null>(null);
  const latest = useRef({ fields, onKept });
  useEffect(() => {
    latest.current = { fields, onKept };
  });

  /** Writes the copy now; false when it did not go through. Nothing to do when the post itself was saved meanwhile. */
  const keep = useCallback(
    () =>
      queue.run(async () => {
        const writing = saveNow.current;
        if (!hasUnsavedChanges(writing) || !base.current) return true;
        try {
          const copy = await adminSaveWorkingCopy(slug, { ...latest.current.fields(), base_version: base.current, copy_version: held.current, writer });
          hold(copy.version);
          setKept(writing);
          setFailed(null);
          if (saveNow.current === writing) latest.current.onKept();
          return true;
        } catch (error) {
          const other = editedElsewhere(error);
          if (other) setElsewhere(other);
          if (isNetworkError(error)) markConnectionDown();
          const retry = isNetworkError(error) || (error instanceof ApiRequestError && isRetryableStatus(error.status));
          setFailed((before) => ({ message: other ? "Edited on another device" : failureReason(error, "Couldn't keep your changes"), retry, attempt: (before?.attempt ?? 0) + 1 }));
          return false;
        }
      }),
    [queue, saveNow, base, slug, writer, hold],
  );

  // Every edit restarts the wait, so the copy is written once typing pauses, as a draft's autosave is. After a failure it is
  // tried again, further apart each time, and at once when the connection is back.
  useEffect(() => {
    if (!live || paused || elsewhere || save.kind !== "dirty" || save === kept) return;
    if (failed && !failed.retry) return;
    const timer = window.setTimeout(() => void keep(), failed ? retryDelay(failed.attempt - 1) : delayMs);
    const unsubscribe = subscribeConnection(() => {
      if (failed && !isConnectionDown()) void keep();
    });
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [live, paused, elsewhere, save, kept, failed, delayMs, keep]);

  // The owner's own save of the post closed the copy on the server.
  useEffect(() => {
    if (save.kind !== "saved" || save.at === null) return;
    hold(null);
    setFailed(null);
  }, [save, hold]);

  /** The copy is closed on the server and its text set aside there. */
  const close = useCallback(
    () =>
      queue.run(async () => {
        try {
          await adminDiscardWorkingCopy(slug);
        } catch (error) {
          // Already closed, from another device: what was wanted.
          if (!(error instanceof ApiRequestError && error.status === 404)) throw error;
        }
        return true;
      }),
    [queue, slug],
  );

  /** From here on the editor works on top of this version of the copy: the one it took in, or the one its text is to replace. */
  const adopt = useCallback(
    (copy: string | null) => {
      hold(copy);
      setElsewhere(null);
      setFailed(null);
    },
    [hold],
  );

  /** Whether the server holds pending changes this editor has not seen, which publishing its own text would throw away. */
  const replacedElsewhere = useCallback(async (): Promise<boolean> => {
    const copy = await adminWorkingCopy(slug);
    if (!copy || copy.version === held.current || copy.writer === writer) return false;
    setElsewhere({ version: copy.version, savedAt: Date.parse(copy.updated_at) / 1000 });
    return true;
  }, [slug, writer]);

  return { pending: version === null ? null : { at: Number(version) / 1000 }, failed, kept, elsewhere, keep, close, adopt, replacedElsewhere };
}
