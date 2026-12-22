"use client";

import { useMemo, useRef } from "react";

/** One request at a time writes the open document. */
export type SaveQueue = {
  /** Whether a write is on its way. */
  busy: () => boolean;
  /** Runs `write` once every write before it has ended, however it ended. */
  run: (write: () => Promise<boolean>) => Promise<boolean>;
};

/**
 * The line that saves of the post and of its pending changes wait in. Two at once would race: an older text could land last, and
 * a copy of the pending changes that lands after they were published would open them again.
 */
export function useSaveQueue(): SaveQueue {
  const running = useRef<Promise<boolean> | null>(null);
  return useMemo(
    () => ({
      busy: () => running.current !== null,
      run: async (write) => {
        while (running.current) await running.current.catch(() => false);
        const sent = write();
        running.current = sent;
        try {
          return await sent;
        } finally {
          if (running.current === sent) running.current = null;
        }
      },
    }),
    [],
  );
}
