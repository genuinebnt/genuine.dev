"use client";

import { useCallback, useRef, useState } from "react";
import { askAssistant, rejoinAnswer } from "../agent/ask";
import { cancelRun } from "../agent/client";
import { pageBackground } from "../agent/background";
import { contextOpen, type OpenPage } from "../agent/context";
import { rememberedThread } from "../agent/currentThread";
import { sentence } from "../agent/messages";
import { emptyView, type RunView } from "../agent/reducer";
import { getThread } from "../agent/threads";
import { aiErrorMessage } from "../editor/aiErrorMessage";

/** `took` is how long an answer took and `looked` how many places it looked at; absent for one read back from an earlier chat. */
export type AskMessage = { role: "user"; content: string } | { role: "assistant"; content: string; took?: number; looked?: number };

/** What a question is about besides its words. `page` is the page behind the palette, which then hands over what it offers (a draft, a selection); a row is only named. */
export type AskAbout = { label: string; sentence: string; open?: OpenPage; page: boolean };

type Talk = { thread: string | null; messages: AskMessage[]; view: RunView | null; error: string | null };

const NOT_ANSWERED = sentence({ id: "answer_unfinished" });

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

  // Counts what the owner asked to see, so a conversation that loads after they moved on is not shown.
  const wanted = useRef(0);

  const reset = useCallback(() => {
    wanted.current += 1;
    running.current?.abort();
    running.current = null;
    setTalk(EMPTY);
  }, []);

  /** Shows an answer as `ask` brings it, then keeps it as the conversation's last message; what it brings after a reset is dropped. */
  const answering = useCallback(async (ask: (signal: AbortSignal, onView: (view: RunView, thread: string | null) => void) => Promise<Omit<Extract<AskMessage, { role: "assistant" }>, "role">>) => {
    const request = new AbortController();
    running.current = request;
    const show = (change: (now: Talk) => Talk) => {
      if (running.current === request) setTalk(change);
    };
    show((now) => ({ ...now, view: { ...emptyView, status: "streaming" }, error: null }));
    try {
      const answer = await ask(request.signal, (view, thread) => show((now) => ({ ...now, view, thread })));
      show((now) => ({ ...now, messages: [...now.messages, { role: "assistant", ...answer }] }));
    } catch (error) {
      show((now) => ({ ...now, error: aiErrorMessage(error) }));
    } finally {
      show((now) => ({ ...now, view: null }));
      if (running.current === request) running.current = null;
    }
  }, []);

  const send = useCallback(
    async (text: string, { about = null, smallModel }: { about?: AskAbout | null; smallModel?: boolean } = {}) => {
      const content = text.trim();
      if (!content || running.current) return;
      wanted.current += 1;
      lastAbout.current = about;
      const started = performance.now();
      setTalk((now) => ({ ...now, messages: [...answered(now.messages), { role: "user", content }] }));
      await answering(async (signal, onView) => {
        let looked = 0;
        const answer = await askAssistant(
          content,
          {
            thread: talk.thread,
            context: about?.page ? pageBackground(about.sentence) : about ? { text: about.sentence, outside: false } : undefined,
            open: about?.page ? (contextOpen() ?? about.open) : about?.open,
            smallModel,
            signal,
          },
          (view, thread) => {
            looked = view.steps.length;
            onView(view, thread);
          },
        );
        return { content: answer.text, took: Math.round(performance.now() - started), looked };
      });
    },
    [answering, talk.thread],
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

  /** Shows an earlier conversation. One still being answered goes on here, as it does in the chat. */
  const open = useCallback(
    async (id: string) => {
      reset();
      const mine = wanted.current;
      // Known before its messages are, so a question typed meanwhile goes on in it.
      setTalk({ ...EMPTY, thread: id });
      try {
        const { turns_list: turns } = await getThread(id);
        if (mine !== wanted.current) return;
        const last = turns.at(-1);
        const messages = turns.flatMap((turn): AskMessage[] => [
          { role: "user", content: turn.prompt },
          ...(turn.answer && turn.status !== "running" ? [{ role: "assistant" as const, content: turn.answer }] : []),
        ]);
        setTalk({ ...EMPTY, thread: id, messages, error: last && !last.answer && last.status !== "running" ? NOT_ANSWERED : null });
        if (last?.status !== "running") return;
        // The chat on this page follows its own conversation already, and does what an answer asks of the browser.
        const watching = rememberedThread() === id;
        await answering(async (signal, onView) => ({ content: await rejoinAnswer(last.run_id, id, { signal, watching }, (view) => onView(view, id)) }));
      } catch {
        if (mine === wanted.current) setTalk({ ...EMPTY, error: "Couldn't load that conversation. Try again." });
      }
    },
    [answering, reset],
  );

  const fail = useCallback((error: string) => setTalk((now) => ({ ...now, error })), []);

  return { ...talk, sending: talk.view !== null, active: talk.messages.length > 0, send, again, stop, open, reset, fail };
}

export type AskConversation = ReturnType<typeof useAskConversation>;
