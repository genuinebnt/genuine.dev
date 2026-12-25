"use client";

import { replyLine, type Reply } from "../../../lib/agent/reply";
import { useAssistantThread } from "./AssistantProvider";
import { Icon } from "./icons";

/** The most of the words a screen reader hears before what the line does. */
const SPOKEN_CHARS = 120;

/** What a sent message replied to, on one line above its words. Pressing it goes to that answer. */
export default function QuotedLine({ reply }: { reply: Reply }) {
  const { turns, goToAnswer } = useAssistantThread();
  const words = replyLine(reply, turns);
  const spoken = words.length > SPOKEN_CHARS ? `${words.slice(0, SPOKEN_CHARS)}…` : words;
  return (
    <button type="button" className="ag-re" aria-label={`Replying to: ${spoken}. Go to that answer`} onClick={(event) => goToAnswer(reply.run, event.currentTarget)}>
      <Icon name="reply" />
      <span>{words}</span>
    </button>
  );
}
