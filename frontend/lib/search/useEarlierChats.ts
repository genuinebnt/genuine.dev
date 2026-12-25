"use client";

import { useCallback, useEffect, useState } from "react";
import { listThreads, patchThread, type ThreadSummary } from "../agent/threads";

/** The owner's conversations with the assistant, newest first, asked for once it is opened and again when `current` changes: an answer can add one or rename it. */
export function useEarlierChats(wanted: boolean, current: string | null): { chats: ThreadSummary[]; archive: (id: string) => void } {
  const [chats, setChats] = useState<ThreadSummary[]>([]);

  const read = useCallback(() => {
    listThreads(null, "chats").then(setChats, () => undefined);
  }, []);
  useEffect(() => {
    if (wanted) read();
  }, [wanted, current, read]);

  const archive = useCallback((id: string) => void patchThread(id, { archived: true }).then(read, () => undefined), [read]);
  return { chats, archive };
}
