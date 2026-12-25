import { useEffect, useState } from "react";
import { listThreads, type ThreadSummary } from "../../../lib/agent/threads";
import { useAssistantThread } from "./AssistantProvider";

/** The list as it last loaded, so an empty chat opened again has it at once and only changes where something did. */
let lastKnown: ThreadSummary[] = [];

/** The conversations last worked on, for the empty screens that offer to carry one on. Reloads when the list changes. */
export function useRecentThreads(limit: number): ThreadSummary[] {
  const [rows, setRows] = useState<ThreadSummary[]>(() => lastKnown.slice(0, limit));
  const { listVersion } = useAssistantThread();
  useEffect(() => {
    const controller = new AbortController();
    listThreads(null, "chats", controller.signal)
      .then((found) => {
        lastKnown = found;
        setRows(found.slice(0, limit));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [listVersion, limit]);
  return rows;
}
