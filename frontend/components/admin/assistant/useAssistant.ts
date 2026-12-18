"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AgentRefused, cancelRun, decideCall, sendToolResult, startRun } from "../../../lib/agent/client";
import { emptyView, reduce, type Action, type RunView } from "../../../lib/agent/reducer";

export type Turn = { id: number; role: "me"; text: string } | { id: number; role: "bot"; prompt: string; view: RunView };

/** The chat's state: the turns so far, and the one run that may be going. */
export function useAssistant() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const abort = useRef<AbortController | null>(null);
  const nextId = useRef(1);
  const active = useRef<{ turn: number; run?: string } | null>(null);

  const apply = useCallback((turn: number, action: Action) => {
    setTurns((all) => all.map((item) => (item.id === turn && item.role === "bot" ? { ...item, view: reduce(item.view, action) } : item)));
  }, []);

  const send = useCallback(
    async (prompt: string) => {
      const text = prompt.trim();
      if (!text || active.current) return;
      const me = nextId.current++;
      const bot = nextId.current++;
      active.current = { turn: bot };
      setTurns((all) => [
        ...all,
        { id: me, role: "me", text },
        { id: bot, role: "bot", prompt: text, view: { ...emptyView, status: "streaming" } },
      ]);
      const controller = new AbortController();
      abort.current = controller;
      try {
        await startRun(
          text,
          (frame) => {
            if (frame.t === "started" && active.current) active.current.run = frame.run;
            apply(bot, frame);
            // No tool runs in this browser yet: say so at once rather than leave the run waiting for an answer.
            if (frame.t === "effect" && frame.effect.effect === "run_tool" && frame.effect.site === "client" && active.current?.run) {
              const call = frame.effect.call.id;
              void sendToolResult(active.current.run, call, { ok: false, message: "This browser has no such tool." }).catch(() => undefined);
              apply(bot, { t: "answered", call });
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
      }
    },
    [apply],
  );

  const stop = useCallback(() => {
    const run = active.current?.run;
    // Tell the server first, so the run ends as "cancelled"; closing the stream alone also stops it, as a fallback.
    if (run) void cancelRun(run).catch(() => undefined);
    abort.current?.abort();
  }, []);

  const decide = useCallback(
    (turn: number, call: string, approve: boolean) => {
      const run = active.current?.run;
      if (!run) return;
      void decideCall(run, call, approve).catch(() => undefined);
      apply(turn, { t: "answered", call });
    },
    [apply],
  );

  // Leaving the page closes the stream, which stops the run on the server.
  useEffect(() => () => abort.current?.abort(), []);

  const busy = turns.some((turn) => turn.role === "bot" && turn.view.status === "streaming");
  return { turns, busy, send, stop, decide };
}
