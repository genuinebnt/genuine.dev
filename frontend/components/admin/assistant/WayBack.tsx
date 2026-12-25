"use client";

import { useAssistantThread } from "./AssistantProvider";
import type { ChatRoom } from "./useAssistant";

/** Goes back to the message whose quoted line was pressed, in the chat it was pressed in (docs/redesign/ReplyRateSearch.html). */
export default function WayBack({ room }: { room: ChatRoom }) {
  const { wayBack } = useAssistantThread();
  if (wayBack?.room !== room) return null;
  return (
    <button type="button" className="ag-back" onClick={wayBack.go}>
      Back to where you were
    </button>
  );
}
