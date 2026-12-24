"use client";

import { useCallback } from "react";
import { copyThread, patchThread } from "../../../lib/agent/threads";
import { failureWords } from "../../../lib/failureWords";
import { showToast } from "../../../lib/toast";
import { useAssistantThread } from "./AssistantProvider";

const refused = (words: string) => (error: unknown) => void showToast({ tone: "error", text: failureWords(error, words) });

/** What can be done with a whole conversation, for the list of conversations and for the commands typed in the chat. */
export function useConversationDeeds() {
  const { changed, openThread, busy } = useAssistantThread();

  /** Goes on in a copy; beside an answer still being written the copy waits in the list. */
  const copy = useCallback(
    (id: string) =>
      copyThread(id).then(async (made) => {
        changed(id);
        if (!busy) await openThread(made);
      }).catch(refused("The conversation could not be copied. Try again in a moment.")),
    [busy, changed, openThread],
  );

  const setPaused = useCallback(
    (id: string, paused: boolean) => patchThread(id, { paused }).then(() => changed(id), refused(`The conversation could not be ${paused ? "paused" : "resumed"}. Try again in a moment.`)),
    [changed],
  );

  /** Puts the open conversation away; Undo brings it back and opens it again. */
  const putAway = useCallback(
    (id: string, how: "archived" | "deleted") =>
      patchThread(id, { [how]: true }).then(
        () => {
          changed(id, undefined, true);
          const bringBack = () => void patchThread(id, { [how]: false }).then(() => (changed(id), openThread(id))).catch(refused("The conversation could not be brought back. It is in your conversations."));
          showToast({ text: `Conversation ${how}`, action: { label: "Undo", run: bringBack } });
        },
        refused("The conversation could not be changed. Try again in a moment."),
      ),
    [changed, openThread],
  );

  return { copy, setPaused, putAway };
}
