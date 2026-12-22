"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { failureReason } from "../../../lib/admin/client";
import { discardFile, isPicture, refuseFile, uploadFile, type SentFile } from "../../../lib/agent/files";
import { shrinkPicture } from "../../../lib/agent/shrinkPicture";

/** A file on its way with the message being written. `kept` is there once the server has it. */
export type Attached = { key: string; name: string; type: string; bytes: number; sent: number; picture?: string; kept?: SentFile };

/** The files of the message being written: they go up as soon as they are chosen, so sending does not wait for them. */
export function useAttachedFiles(say: (notice: string | null) => void) {
  const [files, setFiles] = useState<Attached[]>([]);
  const now = useRef(files);
  const uploads = useRef(new Map<string, AbortController>());
  const nextKey = useRef(1);

  const change = useCallback((next: (all: Attached[]) => Attached[]) => {
    now.current = next(now.current);
    setFiles(now.current);
  }, []);

  const drop = useCallback(
    (key: string) => {
      const gone = now.current.find((file) => file.key === key);
      if (gone?.picture) URL.revokeObjectURL(gone.picture);
      change((all) => all.filter((file) => file.key !== key));
      return gone;
    },
    [change],
  );

  const add = useCallback(
    async (chosen: File[]) => {
      say(null);
      await Promise.all(
        chosen.map(async (file) => {
          const refused = refuseFile(file, now.current.length);
          if (refused) return say(refused);
          const key = String(nextKey.current++);
          const controller = new AbortController();
          uploads.current.set(key, controller);
          change((all) => [...all, { key, name: file.name, type: file.type, bytes: file.size, sent: 0 }]);
          const update = (patch: Partial<Attached>) => change((all) => all.map((item) => (item.key === key ? { ...item, ...patch } : item)));
          try {
            const ready = isPicture(file) ? await shrinkPicture(file).catch(() => null) : file;
            if (controller.signal.aborted) return;
            if (!ready) {
              drop(key);
              return say(`${file.name} could not be opened as a picture. Save it as a JPEG or PNG and attach that.`);
            }
            update({ name: ready.name, type: ready.type, bytes: ready.size, picture: isPicture(ready) ? URL.createObjectURL(ready) : undefined });
            const kept = await uploadFile(ready, (sent) => update({ sent: Math.min(sent, 0.99) }), controller.signal);
            // Taken off in the moment between the last byte and the answer.
            if (controller.signal.aborted) return void discardFile(kept.id);
            update({ kept, sent: 1 });
          } catch (error) {
            if (controller.signal.aborted) return;
            drop(key);
            say(failureReason(error, `${file.name} could not be attached. Try again.`));
          } finally {
            uploads.current.delete(key);
          }
        }),
      );
    },
    [change, drop, say],
  );

  const remove = useCallback(
    (key: string) => {
      uploads.current.get(key)?.abort();
      const gone = drop(key);
      if (gone?.kept) void discardFile(gone.kept.id);
    },
    [drop],
  );

  /** Hands over the files that are up, for the message they go with, and empties the box. */
  const release = useCallback((): SentFile[] => {
    const kept = now.current.flatMap((file) => (file.kept ? [file.kept] : []));
    [...now.current].forEach((file) => drop(file.key));
    return kept;
  }, [drop]);

  /** Puts files that were not sent after all back in the box. */
  const putBack = useCallback((kept: SentFile[]) => change((all) => [...all, ...kept.map((file) => ({ key: String(nextKey.current++), name: file.name, type: file.media_type, bytes: file.bytes, sent: 1, kept: file }))]), [change]);

  // A file still going up when the chat closes is not wanted; one that is up stays for a day, and is then dropped by the server.
  useEffect(() => {
    const going = uploads.current;
    return () => {
      going.forEach((controller) => controller.abort());
      now.current.forEach((file) => file.picture && URL.revokeObjectURL(file.picture));
    };
  }, []);

  return { files, uploading: files.some((file) => !file.kept), add, remove, release, putBack };
}
