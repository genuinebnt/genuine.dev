"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AgentRefused, cancelRun, flagAnswer, followRun, sayToRun, sendToolResult, startRun, turnBack, wasAnswered } from "../../../lib/agent/client";
import { MODE_KEY, parseMode, type ChatMode } from "../../../lib/agent/composer";
import type { Background, OpenPage } from "../../../lib/agent/context";
import { registerSurface } from "../../../lib/actions/surfaces";
import { hasSession } from "../../../lib/auth/session";
import { rememberedThread, rememberThread } from "../../../lib/agent/currentThread";
import { threadFromSearch } from "../../../lib/agent/handoff";
import { answerCall } from "../../../lib/agent/clientActions";
import { readPageContent } from "../../../lib/agent/pageContent";
import type { SentFile } from "../../../lib/agent/files";
import { loadEstimate } from "../../../lib/agent/estimate";
import { emptyView, isGoing, reduce, type Action, type Pending, type RunView } from "../../../lib/agent/reducer";
import { refusalProblem, type Problem } from "../../../lib/agent/messages";
import type { Frame } from "../../../lib/agent/wire";
import { answeredHere, answerWaiting } from "../../../lib/agent/jobsStore";
import { getThread, patchThread, viewFromStored, type StoredTurn } from "../../../lib/agent/threads";
import { unreadableDiagram } from "./useDiagramGate";
import { parseRunCommand, runFromChat } from "../../../lib/admin/workflowRun";

/** `at` is when the turn was asked (ms since the epoch); the day separators and the export read it. */
export type Turn = { id: number; role: "me"; text: string; at: number; /** Slugs of the posts that went with it. */ posts?: string[]; files?: SentFile[] } | { id: number; role: "bot"; prompt: string; view: RunView; at: number; /** This message asked for a plan before anything runs. */ planned?: boolean };

/** What goes with a message: posts, by slug, and files the server keeps. */
export type Carried = { posts?: string[]; files?: SentFile[]; /** The post or series on screen. */ open?: OpenPage };

/** Asking the same thing again (Regenerate, Retry) sends the files that went with it. */
export const filesOfSame = (turns: Turn[], text: string): SentFile[] | undefined => {
  const same = turns.findLast((turn) => turn.role === "me" && turn.text === text);
  return same?.role === "me" ? same.files : undefined;
};

/** The chat's state: the turns so far, and the one run that may be going. */
export function useAssistant() {
  const router = useRouter();
  // What the page-level actions (look at the page, open another) act on.
  useEffect(
    () =>
      registerSurface("page", () => ({
        navigate: (path) => router.push(path),
        read: () => ({ pathname: window.location.pathname, title: document.title, selection: window.getSelection()?.toString() ?? "", ...readPageContent() }),
      })),
    [router],
  );
  const [turns, setTurns] = useState<Turn[]>([]);
  const turnsNow = useRef(turns);
  useEffect(() => {
    turnsNow.current = turns;
  }, [turns]);
  const [thread, setThread] = useState<{ id: string; title: string; pinned: boolean } | null>(null);
  /** Counts up whenever the list of conversations changed, so an open list knows to load again. */
  const [listVersion, setListVersion] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  /** The conversation left open before a reload is still being loaded; a message typed meanwhile waits for it. */
  const [restoring, setRestoring] = useState(false);
  const [mode, setModeState] = useState<ChatMode>("edit");
  const modeNow = useRef<ChatMode>("edit");
  /** The next message asks for a plan first; it is for one message, so it clears when that is sent. */
  const [planFirst, setPlanFirst] = useState(false);
  const planNow = useRef(false);
  const smallNext = useRef(false);
  const threadId = useRef<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const nextId = useRef(1);
  const active = useRef<{ turn: number; run?: string } | null>(null);
  /** Counts what the owner asked to see, so a conversation that loads after they moved on is not shown. */
  const asked = useRef(0);

  // The owner's last choice is kept in this browser; a value it does not know reads as Edit.
  useEffect(() => {
    const stored = parseMode(window.localStorage.getItem(MODE_KEY));
    modeNow.current = stored;
    setModeState(stored);
  }, []);

  const setMode = useCallback((next: ChatMode) => {
    modeNow.current = next;
    setModeState(next);
    window.localStorage.setItem(MODE_KEY, next);
  }, []);

  const togglePlanFirst = useCallback(() => {
    planNow.current = !planNow.current;
    setPlanFirst(planNow.current);
  }, []);

  const apply = useCallback((turn: number, action: Action) => {
    setTurns((all) => all.map((item) => (item.id === turn && item.role === "bot" ? { ...item, view: reduce(item.view, action) } : item)));
  }, []);

  const setView = useCallback((turn: number, view: RunView) => {
    setTurns((all) => all.map((item) => (item.id === turn && item.role === "bot" ? { ...item, view } : item)));
  }, []);

  /** Shows the frames `listen` brings on `turn` until the run ends or this browser stops listening. One run at a time. */
  const follow = useCallback(
    async (turn: number, listen: (onFrame: (frame: Frame, past?: boolean) => void, signal: AbortSignal, onQuiet: () => void) => Promise<unknown>) => {
      const mine: { turn: number; run?: string } = { turn };
      active.current = mine;
      const controller = new AbortController();
      abort.current = controller;
      // Freed with the run's last frame rather than with the stream, so a message queued behind the run is taken at once.
      const release = () => {
        if (active.current === mine) active.current = null;
        if (abort.current === controller) abort.current = null;
      };
      const onFrame = (frame: Frame, past = false) => {
        if (frame.t === "started") mine.run = frame.run;
        if (frame.t === "finished" || frame.t === "failed") release();
        apply(turn, frame);
        if (frame.t === "effect" && frame.effect.effect === "request_owner" && mine.run) {
          const run = mine.run;
          const call = frame.effect.call;
          // A run followed again repeats its frames, the questions already answered here among them.
          if (answeredHere(run, call.id)) apply(turn, { t: "answered", call: call.id });
          // The server has no Mermaid parser. A change this browser finds unreadable goes back to the assistant with the
          // reason, instead of leaving the owner a card they cannot accept.
          else
            void unreadableDiagram(call).then(async (finding) => {
              if (!finding) return;
              apply(turn, { t: "answered", call: call.id });
              await turnBack(run, call.id, [finding]).catch((error: unknown) => {
                if (!wasAnswered(error)) apply(turn, { t: "unanswered", item: { kind: "owner", call } });
              });
            });
        }
        // A tool this browser runs: answer from the registry, so the run never waits on a tool that cannot be done here.
        if (frame.t === "effect" && frame.effect.effect === "run_tool" && frame.effect.site === "client" && mine.run) {
          const run = mine.run;
          const call = frame.effect.call;
          // Asked before this page was listening: most likely done then, and doing it now could move the owner to another page.
          const done = past ? Promise.resolve({ ok: false as const, message: "The page was reloaded before this was done." }) : answerCall(call);
          void done
            .then((result) => sendToolResult(run, call.id, result))
            .catch(() => undefined)
            .finally(() => apply(turn, { t: "answered", call: call.id }));
        }
      };
      try {
        await listen(onFrame, controller.signal, () => apply(turn, { t: "alive" }));
        apply(turn, { t: "connection_lost" });
      } catch (error) {
        if (controller.signal.aborted) {
          apply(turn, { t: "connection_lost" });
        } else {
          const problem: Problem = error instanceof AgentRefused ? refusalProblem(error.status, error.message) : { id: navigator.onLine ? "site_unreachable" : "offline" };
          apply(turn, { t: "refused", problem });
        }
      } finally {
        release();
        setListVersion((n) => n + 1);
      }
    },
    [apply],
  );

  /** Shows `run` on `turn` from its first frame and follows it to its end; one the server no longer holds is shown as it was kept (`stored` until then). */
  const join = useCallback(
    (turn: number, run: string, stored?: StoredTurn) => {
      return follow(turn, async (onFrame, signal, onQuiet) => {
        if (await followRun(run, onFrame, signal, onQuiet)) return;
        const thread = threadId.current;
        const kept = (thread ? (await getThread(thread)).turns_list.find((one) => one.run_id === run) : undefined) ?? stored;
        if (kept) setView(turn, viewFromStored(kept));
      });
    },
    [follow, setView],
  );

  const send = useCallback(
    async (prompt: string, context?: Background, shown?: string, carried: Carried = {}) => {
      const text = prompt.trim();
      if (!text || active.current) return;
      // "/run <name>" is the owner's command, not a question: it never reaches the model.
      const routine = parseRunCommand(text);
      if (routine !== null) {
        void runFromChat(routine);
        return;
      }
      const files = carried.files ?? filesOfSame(turnsNow.current, text);
      const me = nextId.current++;
      const bot = nextId.current++;
      const smallModel = smallNext.current || undefined;
      smallNext.current = false;
      const planned = planNow.current;
      planNow.current = false;
      setPlanFirst(false);
      void loadEstimate()
        .then((estimate) => apply(bot, { t: "estimated", estimate }))
        .catch(() => undefined);
      setTurns((all) => [
        ...all,
        { id: me, role: "me", text: shown?.trim() || text, at: Date.now(), posts: carried.posts?.length ? carried.posts : undefined, files: files?.length ? files : undefined },
        { id: bot, role: "bot", prompt: text, view: { ...emptyView, status: "streaming" }, at: Date.now(), planned: planned || undefined },
      ]);
      await follow(bot, (onFrame, signal, onQuiet) =>
        startRun(
          {
            prompt: text,
            thread: threadId.current,
            context,
            open: carried.open,
            mode: modeNow.current,
            planFirst: planned,
            smallModel,
            files: files?.map((file) => file.id),
            onThread: (id) => {
              threadId.current = id;
              rememberThread(id);
              setThread((current) => current ?? { id, title: text.split("\n")[0].slice(0, 80), pinned: false });
              setListVersion((n) => n + 1);
            },
          },
          onFrame,
          signal,
          onQuiet,
        ),
      );
    },
    [apply, follow],
  );

  const stop = useCallback(() => {
    const run = active.current?.run;
    // The run lives on the server, so Stop is a request; the stream then brings the run's end. Before the run has an id,
    // or if the server can't be told, stop listening at least.
    if (run) void cancelRun(run).catch(() => abort.current?.abort());
    else abort.current?.abort();
  }, []);

  /** Adds the owner's words to the run that is going, taken at its next step. False when it cannot be added now (no run id yet, or the run just ended). */
  const steer = useCallback(
    async (text: string): Promise<boolean> => {
      const current = active.current;
      if (!current?.run) return false;
      try {
        await sayToRun(current.run, text);
      } catch {
        return false;
      }
      apply(current.turn, { t: "steered", text });
      return true;
    },
    [apply],
  );

  /** The owner chose to wait: the run's silence is counted again from now. */
  const keepWaiting = useCallback(() => {
    if (active.current) apply(active.current.turn, { t: "keep_waiting" });
  }, [apply]);

  /** Sends the owner's answer to a waiting change. True when it reached the run; when it did not, the turn says why. */
  const decide = useCallback(
    async (turn: number, call: string, approve: boolean): Promise<boolean> => {
      const asked = turns.find((item) => item.id === turn);
      const view = asked?.role === "bot" ? asked.view : undefined;
      const item = view?.pending.find((waiting) => waiting.call.id === call);
      if (!view?.runId || item?.kind !== "owner") return false;
      const run = view.runId;
      apply(turn, { t: "answered", call });
      let over = false;
      try {
        await answerWaiting({ run, call }, approve);
      } catch (error) {
        if (!wasAnswered(error)) {
          apply(turn, { t: "unanswered", item: { ...item, unsent: approve ? "accept" : "reject" } });
          return false;
        }
        over = error instanceof AgentRefused && error.status === 404;
      }
      // The connection had dropped: the run goes on with this answer, so it is followed again.
      if (!active.current) {
        const following = join(turn, run);
        if (over) await following;
      }
      if (over) apply(turn, { t: "answered_late" });
      return !over;
    },
    [apply, join, turns],
  );

  // Leaving the admin closes the stream. The run finishes on the server and its answer is kept in the conversation.
  useEffect(() => () => abort.current?.abort(), []);

  /** Starts a new conversation. Not while a run is going: that run belongs to this one. Whether the history stays open is the caller's: beside the chat it does, over it it closes. */
  const newChat = useCallback(() => {
    if (active.current) return;
    asked.current += 1;
    threadId.current = null;
    rememberThread(null);
    setThread(null);
    setTurns([]);
  }, []);

  /** Shows a stored conversation; the next message continues it. Rejects, with words for the owner, when it cannot be shown. */
  const openThread = useCallback(async (id: string) => {
    // Showing another conversation over one that is still answering would cut the answer off the screen.
    if (active.current) throw new Error("The assistant is still answering here. Open that conversation when it finishes.");
    const mine = (asked.current += 1);
    const detail = await getThread(id);
    if (mine !== asked.current) return;
    if (active.current) throw new Error("The assistant is still answering here. Open that conversation when it finishes.");
    threadId.current = detail.id;
    rememberThread(detail.id);
    setThread({ id: detail.id, title: detail.title, pinned: detail.pinned });
    const loaded: Turn[] = detail.turns_list.flatMap((stored): Turn[] => {
      const me = nextId.current++;
      const bot = nextId.current++;
      return [
        { id: me, role: "me", text: stored.prompt, at: Date.parse(stored.created_at), files: stored.files?.length ? stored.files : undefined },
        { id: bot, role: "bot", prompt: stored.prompt, view: viewFromStored(stored), at: Date.parse(stored.created_at) },
      ];
    });
    setTurns(loaded);

    // Its last question may still be being answered, or its card be waiting: the run lives on the server, so join it.
    const [stored, shown] = [detail.turns_list.at(-1), loaded.at(-1)];
    if (stored?.status !== "running" || shown?.role !== "bot") return;
    setView(shown.id, { ...emptyView, status: "streaming", runId: stored.run_id });
    void join(shown.id, stored.run_id, stored);
  }, [join, setView]);

  // A reload comes back to the conversation that was open, and joins its answer if it is still being written.
  useEffect(() => {
    const id = rememberedThread();
    // A hand-off link names its own conversation.
    if (!id || !hasSession() || threadFromSearch(window.location.search)) return;
    setRestoring(true);
    void openThread(id)
      .catch((error: unknown) => {
        if (error instanceof AgentRefused && error.status === 404) rememberThread(null);
      })
      .finally(() => setRestoring(false));
  }, [openThread]);

  /** The open conversation was renamed, archived or removed elsewhere (the list). */
  const changed = useCallback((id: string, title?: string, gone?: boolean) => {
    if (threadId.current === id) {
      if (gone) {
        // Its run finishes on the server; this chat is free for the next message, which would be dropped while it listens.
        abort.current?.abort();
        active.current = null;
        threadId.current = null;
        rememberThread(null);
        setThread(null);
        setTurns([]);
      } else if (title) setThread((current) => ({ id, title, pinned: current?.pinned ?? false }));
    }
    setListVersion((n) => n + 1);
  }, []);

  /** Renames the open conversation; false when there is none yet or the server refuses. */
  const rename = useCallback(
    async (title: string): Promise<boolean> => {
      const id = threadId.current;
      if (!id) return false;
      try {
        await patchThread(id, { title });
      } catch {
        return false;
      }
      changed(id, title);
      return true;
    },
    [changed],
  );

  /** Marks an answer wrong (with the owner's words) or takes the mark back; shown at once, put back if the server refuses. */
  const markWrong = useCallback(
    (turn: number, note: string | null) => {
      const run = turns.find((item) => item.id === turn && item.role === "bot");
      const runId = run?.role === "bot" ? run.view.runId : undefined;
      if (!runId || run?.role !== "bot") return;
      const before = run.view.flag ?? null;
      apply(turn, { t: "flagged", note });
      void flagAnswer(runId, note).catch(() => apply(turn, { t: "flagged", note: before }));
    },
    [apply, turns],
  );

  /** Pins or unpins the open conversation, so it comes first in History and under Recent. */
  const togglePin = useCallback(() => {
    const id = threadId.current;
    if (!id) return;
    setThread((current) => (current ? { ...current, pinned: !current.pinned } : current));
    void patchThread(id, { pinned: !thread?.pinned })
      .then(() => setListVersion((n) => n + 1))
      .catch(() => setThread((current) => (current ? { ...current, pinned: Boolean(thread?.pinned) } : current)));
  }, [thread?.pinned]);

  /** The next message goes to the small model, offered when the main one could not be reached. */
  const armSmallModel = useCallback(() => {
    smallNext.current = true;
  }, []);

  const busy = turns.some((turn) => turn.role === "bot" && isGoing(turn.view));
  return { turns, busy, restoring, send, armSmallModel, stop, steer, keepWaiting, decide, thread, newChat, openThread, changed, listVersion, historyOpen, setHistoryOpen, mode, setMode, planFirst, togglePlanFirst, markWrong, togglePin, rename };
}
