"use client";

import { usePhone } from "../../../lib/phone";
import Sheet from "../../ui/Sheet";
import { useAssistantThread } from "./AssistantProvider";
import ThreadList from "./ThreadList";

/** The earlier conversations: beside the chat or over it on a wider screen, and a sheet on a phone, so Back and a pull close it. */
export default function History({ beside = false }: { beside?: boolean }) {
  const { historyOpen, setHistoryOpen } = useAssistantThread();
  const phone = usePhone();
  if (!phone) return historyOpen && <ThreadList beside={beside} />;
  return (
    <Sheet open={historyOpen} onClose={() => setHistoryOpen(false)} title="Conversations" className="ag-hist">
      <ThreadList inSheet />
    </Sheet>
  );
}
