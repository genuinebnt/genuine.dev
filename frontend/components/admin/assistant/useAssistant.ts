"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AgentRefused, cancelRun, decideCall, flagAnswer, sayToRun, sendToolResult, startRun } from "../../../lib/agent/client";
import { MODE_KEY, parseMode, type ChatMode } from "../../../lib/agent/composer";
import { answerCall, type ActionContext } from "../../../lib/agent/clientActions";
import { readPageContent } from "../../../lib/agent/pageContent";
import { loadEstimate } from "../../../lib/agent/estimate";
import { emptyView, reduce, type Action, type RunView } from "../../../lib/agent/reducer";
import { getThread, patchThread, viewFromStored } from "../../../lib/agent/threads";
import { parseRunCommand, runFromChat } from "../../../lib/admin/workflowRun";

/** `at` is when the turn was asked (ms since the epoch); the day separators and the export read it. */
export type Turn = { id: number; role: "me"; text: string; at: number; /** Names of what was attached to it. */ attached?: string[] } | { id: number; role: "bot"; prompt: string; view: RunView; at: number; /** This message asked for a plan before anything runs. */ planned?: boolean };

/** The chat's state: the turns so far, and the one run that may be going. */
export function useAssistant() {
  const router = useRouter();
  const pageContext = useRef<ActionContext>({
    navigate: (path) => router.push(path),
    read: () => ({ pathname: window.location.pathname, title: document.title, selection: window.getSelection()?.toString() ?? "", content: readPageContent() }),
  });
  const [turns, setTurns] = useState<Turn[]>([]);
  const [thread, setThread] = useState<{ id: string; title: string; pinned: boolean } | null>(null);
  /** Counts up whenever the list of conversations changed, so an open list knows to load again. */
  const [listVersion, setListVersion] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [mode, setModeState] = useState<ChatMode>("edit");
  const modeNow = useRef<ChatMode>("edit");
  /** The next message asks for a plan first; it is for one message, so it clears when that is sent. */
  const [planFirst, setPlanFirst] = useState(false);
  const planNow = useRef(false);
  const threadId = useRef<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const nextId = useRef(1);
  const active = useRef<{ turn: number; run?: string } | null>(null);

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

  const send = useCallback(
    async (prompt: string, context?: string, shown?: string, attached?: string[]) => {
      const text = prompt.trim();
      if (!text || active.current) return;
      // "/run <name>" is the owner's command, not a question: it never reaches the model.
      const routine = parseRunCommand(text);
      if (routine !== null) {
        void runFromChat(routine);
        return;
      }
      const me = nextId.current++;
      const bot = nextId.current++;
      active.current = { turn: bot };
      const planned = planNow.current;
      planNow.current = false;
      setPlanFirst(false);
      void loadEstimate()
        .then((estimate) => apply(bot, { t: "estimated", estimate }))
        .catch(() => undefined);
      setTurns((all) => [
        ...all,
        { id: me, role: "me", text: shown?.trim() || text, at: Date.now(), attached: attached?.length ? attached : undefined },
        { id: bot, role: "bot", prompt: text, view: { ...emptyView, status: "streaming" }, at: Date.now(), planned: planned || undefined },
      ]);
      const controller = new AbortController();
      abort.current = controller;
      try {
        await startRun(
          {
            prompt: text,
            thread: threadId.current,
            context,
            mode: modeNow.current,
            planFirst: planned,
            onThread: (id) => {
              threadId.current = id;
              setThread((current) => current ?? { id, title: text.split("\n")[0].slice(0, 80), pinned: false });
              setListVersion((n) => n + 1);
            },
          },
          (frame) => {
            if (frame.t === "started" && active.current) active.current.run = frame.run;
            apply(bot, frame);
            // A tool this browser runs: answer from the registry, so the run never waits on a tool that cannot be done here.
            if (frame.t === "effect" && frame.effect.effect === "run_tool" && frame.effect.site === "client" && active.current?.run) {
              const run = active.current.run;
              const call = frame.effect.call;
              void answerCall(call, pageContext.current)
                .then((result) => sendToolResult(run, call.id, result))
                .catch(() => undefined)
                .finally(() => apply(bot, { t: "answered", call: call.id }));
            }
          },
          controller.signal,
        );
        apply(bot, { t: "connection_lost" });
      } catch (error) {
        if (controller.signal.aborted) {
          apply(bot, { t: "connection_lost" });
        } else {
          const message = error instanceof AgentRefused ? error.message : "The assistant couldn't be reached. Check your connection and try again.";
          apply(bot, { t: "failed", message });
        }
      } finally {
        active.current = null;
        abort.current = null;
        setListVersion((n) => n + 1);
      }
    },
    [apply],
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

  const decide = useCallback(
    (turn: number, call: string, approve: boolean) => {
      const run = active.current?.run;
      if (!run) return;
      void decideCall(run, call, approve).catch(() => undefined);
      apply(turn, { t: "answered", call });
    },
    [apply],
  );

  // Leaving the admin closes the stream. The run finishes on the server and its answer is kept in the conversation.
  useEffect(() => () => abort.current?.abort(), []);

  /** Starts a new conversation. Not while a run is going: that run belongs to this one. Whether the history stays open is the caller's: beside the chat it does, over it it closes. */
  const newChat = useCallback(() => {
    if (active.current) return;
    threadId.current = null;
    setThread(null);
    setTurns([]);
  }, []);

  /** Shows a stored conversation; the next message continues it. Rejects, with words for the owner, when it cannot be shown. */
  const openThread = useCallback(async (id: string) => {
    // Showing another conversation over one that is still answering would cut the answer off the screen.
    if (active.current) throw new Error("The assistant is still answering here. Open that conversation when it finishes.");
    const detail = await getThread(id);
    if (active.current) throw new Error("The assistant is still answering here. Open that conversation when it finishes.");
    threadId.current = detail.id;
    setThread({ id: detail.id, title: detail.title, pinned: detail.pinned });
    const loaded: Turn[] = detail.turns_list.flatMap((stored): Turn[] => {
      const me = nextId.current++;
      const bot = nextId.current++;
      return [
        { id: me, role: "me", text: stored.prompt, at: Date.parse(stored.created_at) },
        { id: bot, role: "bot", prompt: stored.prompt, view: viewFromStored(stored), at: Date.parse(stored.created_at) },
      ];
    });
    setTurns(loaded);
  }, []);

  /** The open conversation was renamed, archived or removed elsewhere (the list). */
  const changed = useCallback((id: string, title?: string, gone?: boolean) => {
    if (threadId.current === id) {
      if (gone) {
        threadId.current = null;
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

  const busy = turns.some((turn) => turn.role === "bot" && turn.view.status === "streaming");
  return { turns, busy, send, stop, steer, keepWaiting, decide, thread, newChat, openThread, changed, listVersion, historyOpen, setHistoryOpen, mode, setMode, planFirst, togglePlanFirst, markWrong, togglePin, rename };
}
