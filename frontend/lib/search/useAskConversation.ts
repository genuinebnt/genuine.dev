"use client";

import { useCallback, useRef, useState } from "react";
import { askAssistant } from "../agent/ask";
import { getThread } from "../agent/threads";
import { aiErrorMessage } from "../editor/aiErrorMessage";

export type AskMessage = { role: "user" | "assistant"; content: string };

type Talk = { thread: string | null; messages: AskMessage[]; sending: boolean; error: string | null };

const EMPTY: Talk = { thread: null, messages: [], sending: false, error: null };

/** The messages without a last question that got no answer: asking again, or asking something else, takes its place. */
const answered = (messages: AskMessage[]) => (messages.at(-1)?.role === "user" ? messages.slice(0, -1) : messages);

/**
 * The conversation in ⌘K's assistant. It lives beside the palette's own state, so going back to the results and
 * returning finds it as it was. Each conversation is an assistant thread, the same list the Assistant page shows.
 */
export function useAskConversation() {
  const [talk, setTalk] = useState<Talk>(EMPTY);
  // The request in flight; a new conversation or closing the palette aborts it, and its answer is then dropped.
  const running = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    running.current?.abort();
    running.current = null;
    setTalk(EMPTY);
  }, []);

  const send = useCallback(
    async (text: string) => {
      const asked = text.trim();
      if (!asked || running.current) return;
      const request = new AbortController();
      running.current = request;
      setTalk((now) => ({ ...now, messages: [...answered(now.messages), { role: "user", content: asked }], sending: true, error: null }));
      try {
        // Read when sending, not when the palette opened: the owner may have edited the post since. Unset outside the editor.
        const open = window.__getEditorDoc?.();
        const answer = await askAssistant(asked, {
          thread: talk.thread,
          context: open ? { text: `Title: ${open.title}\n\n${open.body}`, outside: open.outside } : undefined,
          signal: request.signal,
        });
        if (running.current !== request) return;
        setTalk((now) => ({ ...now, thread: answer.thread, messages: [...now.messages, { role: "assistant", content: answer.text }] }));
      } catch (error) {
        if (running.current === request) setTalk((now) => ({ ...now, error: aiErrorMessage(error) }));
      } finally {
        if (running.current === request) {
          running.current = null;
          setTalk((now) => ({ ...now, sending: false }));
        }
      }
    },
    [talk.thread],
  );

  const open = useCallback(
    (id: string) => {
      reset();
      getThread(id)
        .then((detail) =>
          setTalk({
            ...EMPTY,
            thread: detail.id,
            messages: detail.turns_list.flatMap((turn): AskMessage[] => [
              { role: "user", content: turn.prompt },
              ...(turn.answer ? [{ role: "assistant" as const, content: turn.answer }] : []),
            ]),
          }),
        )
        .catch(() => setTalk({ ...EMPTY, error: "Couldn't load that conversation. Try again." }));
    },
    [reset],
  );

  const fail = useCallback((error: string) => setTalk((now) => ({ ...now, error })), []);

  return { ...talk, active: talk.messages.length > 0, send, open, reset, fail };
}

export type AskConversation = ReturnType<typeof useAskConversation>;
