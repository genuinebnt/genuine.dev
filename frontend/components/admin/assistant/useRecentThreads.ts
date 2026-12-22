import { useEffect, useState } from "react";
import { listThreads, type ThreadSummary } from "../../../lib/agent/threads";
import { useAssistantThread } from "./AssistantProvider";

/** The conversations last worked on, for the empty screens that offer to carry one on. Reloads when the list changes. */
export function useRecentThreads(limit: number): ThreadSummary[] {
  const [rows, setRows] = useState<ThreadSummary[]>([]);
  const { listVersion } = useAssistantThread();
  useEffect(() => {
    const controller = new AbortController();
    listThreads("", "chats", controller.signal)
      .then((found) => setRows(found.slice(0, limit)))
      .catch(() => undefined);
    return () => controller.abort();
  }, [listVersion, limit]);
  return rows;
}
