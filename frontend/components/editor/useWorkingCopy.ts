"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { adminDiscardWorkingCopy, adminDocVersion, adminSaveWorkingCopy, ApiRequestError, editedElsewhere, failureReason, type DocVersion, type WorkingCopy, type WorkingCopyFields } from "../../lib/admin/client";
import type { PendingChanges } from "../../lib/admin/types";
import { isConnectionDown, isNetworkError, markConnectionDown, subscribeConnection } from "../../lib/connection";
import { hasUnsavedChanges, isRetryableStatus, retryDelay, type SaveState } from "../../lib/editor/saveState";
import type { SavedElsewhere } from "../../lib/editor/elsewhere";
import type { SaveQueue } from "./useSaveQueue";
import type { Asks } from "./useServerWatch";

/** Why the last autosave of the pending changes did not go through. `attempt` counts the failures in a row; `retry` as in `SaveState`. */
type Failure = { message: string; retry: boolean; attempt: number };

/**
 * A live post's pending changes (plan §39). While the owner edits a post that is already live, the text is autosaved to the
 * server as a working copy instead of waiting in the tab; readers keep seeing the live post until the owner saves it ("Publish
 * changes"), which closes the copy on the server. `save` is the editor's own state against the live post, which this does not
 * change: a copy autosave is not a save of the post. `kept` says which of those states the server's copy already holds. The
 * assistant writes its accepted changes to a live post into the same copy, so it is watched as the post itself is.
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
  /** The pending changes the editor opened with, when there were some. */
  opened: PendingChanges | null | undefined;
  /** The server took this copy; `all` when nothing was typed since it was sent. */
  onKept: (copy: WorkingCopy, all: boolean) => void;
}) {
  /** The copy as this editor last read or wrote it. */
  const [copy, setCopy] = useState<PendingChanges | null>(opened ?? null);
  const held = useRef(copy);
  /** Bumped whenever `held` moves, as `saves` is in `useSavedElsewhere`. */
  const moves = useRef(0);
  const hold = useCallback((next: PendingChanges | null) => {
    held.current = next;
    moves.current += 1;
    setCopy(next);
  }, []);
  /** Names this editor's own writes, so one whose answer was lost is not taken for another device's. */
  const [writer] = useState(() => crypto.randomUUID());
  const [kept, setKept] = useState<SaveState | null>(null);
  const [failed, setFailed] = useState<Failure | null>(null);
  const [elsewhere, setElsewhere] = useState<SavedElsewhere | null>(null);
  /** What the server holds instead, while `elsewhere` is set. */
  const theirs = useRef<PendingChanges | null>(null);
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
          const taken = await adminSaveWorkingCopy(slug, { ...latest.current.fields(), base_version: base.current, copy_version: held.current?.version ?? null, writer });
          hold({ version: taken.version, saved_at: Date.parse(taken.updated_at) / 1000, by_assistant: false, writer });
          setKept(writing);
          setFailed(null);
          latest.current.onKept(taken, saveNow.current === writing);
          return true;
        } catch (error) {
          const other = editedElsewhere(error);
          if (other) {
            theirs.current = { version: other.version, saved_at: other.savedAt, by_assistant: false, writer: null };
            setElsewhere(other);
          }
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

  /** From here on the editor works on top of this version of the copy: the one it took in, or the one its text is to replace. */
  const adopt = useCallback(
    (next: PendingChanges | null) => {
      hold(next);
      setElsewhere(null);
      setFailed(null);
    },
    [hold],
  );

  // The owner's own save of the post closed the copy on the server.
  useEffect(() => {
    if (save.kind === "saved" && save.at !== null) adopt(null);
  }, [save, adopt]);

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

  /** "Keep mine": the next autosave is made on top of what the server holds, and replaces it. */
  const adoptTheirs = useCallback(() => adopt(theirs.current), [adopt]);

  /** Flags the server's pending changes when they are not the ones this editor holds, or are gone. True when it did. */
  const compare = useCallback(
    (server: DocVersion): boolean => {
      const pending = server.pending ?? null;
      if (pending?.version === held.current?.version || (pending !== null && pending.writer === writer)) return false;
      theirs.current = pending;
      setElsewhere(pending ? { version: pending.version, savedAt: pending.saved_at } : { version: server.version, savedAt: server.saved_at });
      return true;
    },
    [writer],
  );

  const ask: Asks = useCallback(() => {
    const movesBefore = moves.current;
    return (server) => void (moves.current === movesBefore && compare(server));
  }, [compare]);

  /** Whether the server holds pending changes this editor has not seen, which publishing its own text would throw away. */
  const replacedElsewhere = useCallback(async (): Promise<boolean> => {
    const server = await adminDocVersion(slug);
    return Boolean(server.pending) && compare(server);
  }, [slug, compare]);

  const flag = useCallback((found: SavedElsewhere) => setElsewhere(found), []);

  const pending = useMemo(() => copy && { at: copy.saved_at * 1000, byAssistant: copy.by_assistant }, [copy]);
  return { pending, failed, kept, elsewhere, keep, close, adopt, adoptTheirs, replacedElsewhere, flag, ask };
}
