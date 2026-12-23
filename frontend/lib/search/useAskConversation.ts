"use client";

import { useCallback, useRef, useState } from "react";
import { askAssistant } from "../agent/ask";
import { cancelRun } from "../agent/client";
import { pageBackground } from "../agent/background";
import { contextOpen, type OpenPage } from "../agent/context";
import { emptyView, type RunView } from "../agent/reducer";
import { getThread } from "../agent/threads";
import { aiErrorMessage } from "../editor/aiErrorMessage";

/** `took` is how long an answer took and `looked` how many places it looked at; absent for one read back from an earlier chat. */
export type AskMessage = { role: "user"; content: string } | { role: "assistant"; content: string; took?: number; looked?: number };

/** What a question is about besides its words. `page` is the page behind the palette, which then hands over what it offers (a draft, a selection); a row is only named. */
export type AskAbout = { label: string; sentence: string; open?: OpenPage; page: boolean };

type Talk = { thread: string | null; messages: AskMessage[]; view: RunView | null; error: string | null };

const EMPTY: Talk = { thread: null, messages: [], view: null, error: null };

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

  // What the last question was about, for asking it again.
  const lastAbout = useRef<AskAbout | null>(null);

  const reset = useCallback(() => {
    running.current?.abort();
    running.current = null;
    setTalk(EMPTY);
  }, []);

  const send = useCallback(
    async (text: string, { about = null, smallModel }: { about?: AskAbout | null; smallModel?: boolean } = {}) => {
      const asked = text.trim();
      if (!asked || running.current) return;
      const request = new AbortController();
      running.current = request;
      lastAbout.current = about;
      const started = performance.now();
      let looked = 0;
      setTalk((now) => ({ ...now, messages: [...answered(now.messages), { role: "user", content: asked }], view: emptyView, error: null }));
      try {
        const answer = await askAssistant(
          asked,
          {
            thread: talk.thread,
            context: about?.page ? pageBackground(about.sentence) : about ? { text: about.sentence, outside: false } : undefined,
            open: about?.page ? (contextOpen() ?? about.open) : about?.open,
            smallModel,
            signal: request.signal,
          },
          (view, thread) => {
            looked = view.steps.length;
            if (running.current === request) setTalk((now) => ({ ...now, view, thread }));
          },
        );
        if (running.current !== request) return;
        setTalk((now) => ({ ...now, thread: answer.thread, messages: [...now.messages, { role: "assistant", content: answer.text, took: Math.round(performance.now() - started), looked }] }));
      } catch (error) {
        if (running.current === request) setTalk((now) => ({ ...now, error: aiErrorMessage(error) }));
      } finally {
        if (running.current === request) {
          running.current = null;
          setTalk((now) => ({ ...now, view: null }));
        }
      }
    },
    [talk.thread],
  );

  /** Asks the last question once more, as a new turn of the same conversation. */
  const question = talk.messages.findLast((message) => message.role === "user")?.content;
  const again = useCallback(
    (options: { smallModel?: boolean } = {}) => {
      if (question) void send(question, { ...options, about: lastAbout.current });
    },
    [question, send],
  );

  /** The run lives on the server, so Stop is a request to it; the stream then ends by itself. */
  const run = talk.view?.runId;
  const stop = useCallback(() => {
    if (run) void cancelRun(run).catch(() => undefined);
  }, [run]);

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

  return { ...talk, sending: talk.view !== null, active: talk.messages.length > 0, send, again, stop, open, reset, fail };
}

export type AskConversation = ReturnType<typeof useAskConversation>;
