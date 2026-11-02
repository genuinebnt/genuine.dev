"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { answerReducer } from "../../lib/companion/answer";
import { CompanionRefused, streamCompanion, type CompanionRequest } from "../../lib/companion/client";

/** The companion's current answer, filled in as the API streams it. Asking again or leaving drops the one in flight. */
export function useCompanion() {
  const [answer, dispatch] = useReducer(answerReducer, { phase: "idle" });
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const ask = useCallback(async (request: CompanionRequest, label: string) => {
    controller.current?.abort();
    const mine = new AbortController();
    controller.current = mine;
    dispatch({ type: "ask", label });
    try {
      await streamCompanion(request, (event) => dispatch({ type: "event", event }), mine.signal);
    } catch (err) {
      if (mine.signal.aborted) return;
      if (err instanceof CompanionRefused) dispatch({ type: "refused", reason: err.reason, message: err.message });
      else dispatch({ type: "event", event: { t: "error", message: "The companion couldn't be reached. Check your connection." } });
    }
  }, []);

  const stop = useCallback(() => {
    controller.current?.abort();
    dispatch({ type: "stop" });
  }, []);

  const clear = useCallback(() => {
    controller.current?.abort();
    dispatch({ type: "clear" });
  }, []);

  return { answer, ask, stop, clear };
}
