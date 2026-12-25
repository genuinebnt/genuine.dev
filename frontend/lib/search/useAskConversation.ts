"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { followAnswer, followQuestion, noAnswer, notStarted } from "../agent/ask";
import { AgentRefused, cancelRun, wasAnswered } from "../agent/client";
import { pageBackground } from "../agent/background";
import { contextOpen, type OpenPage } from "../agent/context";
import { rememberedThread } from "../agent/currentThread";
import { answeredHere, answerWaiting, onAnswered } from "../agent/jobsStore";
import type { Problem } from "../agent/messages";
import { emptyView, waitingForOwner, type Pending, type RunView } from "../agent/reducer";
import { getThread, viewFromStored } from "../agent/threads";
import { keepPlace, keptPlace, type KeptPlace } from "./keptPlace";

/** One question, when it was asked (ms since the epoch), and its answer. `problem` is why there is no whole answer. */
export type AskTurn = { question: string; at: number; view: RunView; problem?: Problem };

/** What a question is about besides its words. `page` is the page behind the palette, which then hands over what it offers (a draft, a selection); a row is only named. */
export type AskAbout = { label: string; sentence: string; open?: OpenPage; page: boolean };

type Talk = { thread: string | null; turns: AskTurn[]; /** Its last answer is being written. */ answering: boolean; error: Problem | null };

const EMPTY: Talk = { thread: null, turns: [], answering: false, error: null };
const STARTING: RunView = { ...emptyView, status: "streaming" };

/** The turns without a last question that got no answer: asking again, or asking something else, takes its place. */
const answered = (turns: AskTurn[]) => (turns.at(-1)?.problem && !turns.at(-1)?.view.text ? turns.slice(0, -1) : turns);

const changeLast = (now: Talk, change: Partial<AskTurn>): Talk => ({ ...now, turns: now.turns.map((turn, at) => (at === now.turns.length - 1 ? { ...turn, ...change } : turn)) });

const problemOf = (view: RunView) => noAnswer(view) ?? undefined;

/**
 * The conversation in ⌘K's assistant, which is ⌘K's own: closing the palette puts it away and leaves its answer going, and it can be
 * gone on with later, also after a reload. It is an assistant thread, in the same list the Assistant page shows.
 */
export function useAskConversation() {
  const [talk, setTalk] = useState<Talk>(EMPTY);
  /** Where the owner was, for the row that goes on from there. */
  const [kept, setKept] = useState<KeptPlace | null>(null);
  /** The conversation is on screen, and the next question goes on in it. */
  const [shown, setShown] = useState(false);
  /** The owner's answers that did not arrive, by call. A new object also draws the cards again when one was answered. */
  const [unsent, setUnsent] = useState<Record<string, "accept" | "reject">>({});
  const now = useRef(talk);
  useEffect(() => {
    now.current = talk;
  }, [talk]);

  useEffect(() => setKept(keptPlace()), []);
  const keep = useCallback((place: KeptPlace | null) => {
    setKept(place);
    keepPlace(place);
  }, []);

  // The request in flight; a new conversation aborts it, and its answer is then dropped.
  const running = useRef<AbortController | null>(null);

  // What the last question was about, for asking it again.
  const lastAbout = useRef<AskAbout | null>(null);

  // Counts what the owner asked to see, so a conversation that loads after they moved on is not shown.
  const wanted = useRef(0);

  const clear = useCallback(() => {
    wanted.current += 1;
    running.current?.abort();
    running.current = null;
    setTalk(EMPTY);
    setUnsent({});
  }, []);

  /** Lets go of the conversation: the next question starts another. */
  const reset = useCallback(() => {
    clear();
    keep(null);
    setShown(false);
  }, [clear, keep]);

  /** The palette was closed: the conversation is put away as it is. One that had not loaded yet is not waited for. */
  const putAway = useCallback(() => {
    if (now.current.turns.length === 0) clear();
    setShown(false);
  }, [clear]);

  /** Follows an answer on the last turn; what it brings after a reset is dropped. */
  const follow = useCallback(async (listen: (signal: AbortSignal, onView: (view: RunView, thread?: string | null) => void) => Promise<RunView>) => {
    const request = new AbortController();
    running.current = request;
    const show = (change: (now: Talk) => Talk) => {
      if (running.current === request) setTalk(change);
    };
    show((now) => ({ ...now, answering: true, error: null }));
    try {
      const view = await listen(request.signal, (view, thread) => show((now) => changeLast(thread ? { ...now, thread } : now, { view })));
      show((now) => changeLast(now, { view, problem: problemOf(view) }));
    } catch (error) {
      show((now) => changeLast(now, { problem: notStarted(error) }));
    } finally {
      show((now) => ({ ...now, answering: false }));
      if (running.current === request) running.current = null;
    }
  }, []);

  const send = useCallback(
    async (text: string, { about = null, smallModel }: { about?: AskAbout | null; smallModel?: boolean } = {}) => {
      const question = text.trim();
      if (!question) return;
      // One that was put away is not gone on with unless the owner says so.
      if (!shown) clear();
      if (running.current) return;
      wanted.current += 1;
      lastAbout.current = about;
      const thread = shown ? talk.thread : null;
      const title = (shown && talk.turns[0]?.question) || question;
      setShown(true);
      setTalk((now) => ({ ...now, turns: [...answered(now.turns), { question, at: Date.now(), view: STARTING }] }));
      let named = false;
      await follow(async (signal, onView) => {
        const { view } = await followQuestion(
          question,
          {
            thread,
            context: about?.page ? pageBackground(about.sentence) : about ? { text: about.sentence, outside: false } : undefined,
            open: about?.page ? (contextOpen() ?? about.open) : about?.open,
            smallModel,
            signal,
          },
          (view, id) => {
            if (id && !named && !signal.aborted) {
              named = true;
              keep({ id, title, at: new Date().toISOString() });
            }
            onView(view, id);
          },
        );
        return view;
      });
    },
    [clear, follow, keep, shown, talk.thread, talk.turns],
  );

  const last = talk.turns.at(-1);

  /** Asks the last question once more, as a new turn of the same conversation. */
  const question = last?.question;
  const again = useCallback(
    (options: { smallModel?: boolean } = {}) => {
      if (!question) return;
      // One that has gone quiet is let go of first, on the server too, so that it does not answer beside the new one.
      if (running.current) {
        const quiet = now.current.turns.at(-1)?.view.runId;
        if (quiet) void cancelRun(quiet).catch(() => undefined);
        running.current.abort();
        running.current = null;
        setTalk((now) => ({ ...changeLast(now, { problem: { id: "stopped_by_you" } }), answering: false }));
      }
      void send(question, { ...options, about: lastAbout.current });
    },
    [question, send],
  );

  /** The run lives on the server, so Stop is a request to it; the stream then ends by itself. */
  const run = talk.answering ? last?.view.runId : undefined;
  const stop = useCallback(() => {
    if (run) void cancelRun(run).catch(() => undefined);
  }, [run]);

  /** Follows the run of the last turn again, from its first step. */
  const rejoin = useCallback(
    (run: string, thread: string) =>
      // The chat on this page follows its own conversation already, and does what an answer asks of the browser.
      follow((signal, onView) => followAnswer(run, thread, { signal, watching: rememberedThread() === thread }, (view) => onView(view))),
    [follow],
  );

  /** Shows an earlier conversation. One still being answered goes on here, as it does in the chat. */
  const open = useCallback(
    async (id: string, title = "") => {
      clear();
      const mine = wanted.current;
      setShown(true);
      // Known before its messages are, so a question typed meanwhile goes on in it.
      setTalk({ ...EMPTY, thread: id });
      try {
        const { turns_list: turns } = await getThread(id);
        if (mine !== wanted.current) return;
        const last = turns.at(-1);
        const going = last?.status === "running";
        setTalk({
          ...EMPTY,
          thread: id,
          turns: turns.map((turn): AskTurn => {
            const at = Date.parse(turn.created_at);
            if (turn.status === "running") return { question: turn.prompt, at, view: { ...STARTING, runId: turn.run_id } };
            const view = viewFromStored(turn);
            return { question: turn.prompt, at, view, problem: turn.answer ? undefined : { id: "answer_unfinished" } };
          }),
        });
        keep({ id, title: title || turns[0]?.prompt || "", at: last?.created_at ?? new Date().toISOString() });
        if (going) await rejoin(last.run_id, id);
      } catch {
        if (mine === wanted.current) setTalk({ ...EMPTY, thread: id, error: { id: "conversation_not_loaded" } });
      }
    },
    [clear, keep, rejoin],
  );

  /** Goes on where the owner was when they closed ⌘K. */
  const goOn = useCallback(() => {
    if (!kept) return;
    const { thread, turns } = now.current;
    if (thread !== kept.id || turns.length === 0) return void open(kept.id, kept.title);
    setShown(true);
    if (running.current) return;
    // It may have been gone on with in the chat meanwhile.
    const mine = wanted.current;
    void getThread(kept.id).then(
      ({ turns_list: stored }) => {
        if (mine === wanted.current && stored.at(-1)?.run_id !== turns.at(-1)?.view.runId) void open(kept.id, kept.title);
      },
      () => undefined,
    );
  }, [kept, open]);

  /** The changes the last answer asks the owner about, oldest first. */
  const waiting = last ? waitingForOwner(last.view).flatMap(({ call }): Extract<Pending, { kind: "owner" }>[] => (answeredHere(last.view.runId ?? "", call.id) ? [] : [{ kind: "owner", call, unsent: unsent[call.id] }])) : [];

  /** Sends the owner's answer to a waiting change. True when it reached the run; when it did not, its card offers it again. */
  const decide = useCallback(
    async (call: string, approve: boolean, words?: string): Promise<boolean> => {
      const { thread, turns } = now.current;
      const run = turns.at(-1)?.view.runId;
      if (!run || !thread) return false;
      const sending = answerWaiting({ run, call }, approve, words);
      setUnsent(({ [call]: _, ...others }) => others);
      try {
        await sending;
        return true;
      } catch (error) {
        if (!wasAnswered(error)) {
          setUnsent((all) => ({ ...all, [call]: approve ? "accept" : "reject" }));
          return false;
        }
        if (!(error instanceof AgentRefused) || error.status !== 404) return true;
        setTalk((now) => (now.turns.at(-1)?.view.runId === run ? changeLast(now, { problem: { id: "answer_too_late" } }) : now));
        return false;
      }
    },
    [],
  );

  // A change can be answered here, in the chat or in the inbox: its card goes, and a run whose connection had dropped is followed again.
  useEffect(
    () =>
      onAnswered(({ run }) => {
        const { thread, turns } = now.current;
        if (!thread || turns.at(-1)?.view.runId !== run) return;
        setUnsent((all) => ({ ...all }));
        if (!running.current) void rejoin(run, thread);
      }),
    [rejoin],
  );

  const fail = useCallback((error: Problem) => setTalk((now) => ({ ...now, error })), []);

  return {
    thread: shown ? talk.thread : null,
    turns: shown ? talk.turns : [],
    error: shown ? talk.error : null,
    sending: shown && talk.answering,
    active: shown && talk.turns.length > 0,
    /** An earlier conversation is on its way. */
    loading: shown && talk.thread !== null && talk.turns.length === 0 && !talk.error,
    waiting: shown ? waiting : [],
    /** The conversation the owner can go on with, and how it stands when that is known here. */
    kept: kept && { ...kept, turns: talk.thread === kept.id ? talk.turns : [], stands: talk.thread !== kept.id ? null : waiting.length > 0 ? ("waits" as const) : talk.answering ? ("answering" as const) : null },
    send,
    again,
    stop,
    open,
    goOn,
    decide,
    putAway,
    reset,
    fail,
  };
}

export type AskConversation = ReturnType<typeof useAskConversation>;
