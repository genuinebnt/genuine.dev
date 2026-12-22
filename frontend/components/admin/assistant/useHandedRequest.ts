import { useEffect, type RefObject } from "react";
import { takeDockRequest, useDockRequest } from "../../../lib/agent/dock";
import type { ComposerHandle } from "./Composer";

/**
 * Does what another part of the site asked of the chat: shows a conversation (the tray's Review), sends a prompt (a palette action)
 * or both, the prompt in that conversation. An "Open" that did nothing would look broken, so `onProblem` hears why it could not.
 */
export function useHandedRequest(composer: RefObject<ComposerHandle | null>, openThread: (id: string) => Promise<void>, onProblem: (message: string | null) => void) {
  const request = useDockRequest();
  useEffect(() => {
    if (!request) return;
    const taken = takeDockRequest();
    if (!taken) return;
    const say = () => {
      if (taken.prompt) composer.current?.submit(taken.prompt);
      if (taken.draft) composer.current?.setDraft(taken.draft);
    };
    if (!taken.thread) return say();
    onProblem(null);
    openThread(taken.thread).then(say, (error: unknown) =>
      onProblem(error instanceof Error && error.message.startsWith("The assistant") ? error.message : "That conversation could not be opened. Try again."),
    );
  }, [request, openThread, composer, onProblem]);
}
