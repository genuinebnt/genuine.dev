"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { useAssistantOn } from "../../lib/agent/available";
import { answerReducer } from "../../lib/companion/answer";
import { CompanionRefused, streamCompanion, type CompanionRequest } from "../../lib/companion/client";
import { ownerQuestion } from "../../lib/companion/ownerAsk";
import { useAssistantAsk } from "../ai/useAssistantAsk";

/** The visitors' helper: its current answer, filled in as the API streams it. Asking again or leaving drops the one in flight. */
function useGuestHelper() {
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

/**
 * Who answers a reading card, and the answer so far. A visitor asks the guests' helper and the answer opens in the answer drawer.
 * The signed-in owner asks their own assistant, so the answer is a conversation and `open` shows it there, like every other one.
 */
export function useCompanion() {
  const assistantOn = useAssistantOn();
  const guest = useGuestHelper();
  const own = useAssistantAsk();
  const [askGuest, askOwn, clearGuest] = [guest.ask, own.ask, guest.clear];
  const ask = useCallback(
    (request: CompanionRequest, label: string) => {
      if (!assistantOn) return askGuest(request, label);
      // One card holds one answer: one asked for before the assistant was known to be on goes.
      clearGuest();
      const { prompt, ...options } = ownerQuestion(request);
      return askOwn(prompt, label, options);
    },
    [assistantOn, askGuest, askOwn, clearGuest],
  );
  return assistantOn && guest.answer.phase === "idle" ? { ...own, ask, links: "anywhere" as const } : { ...guest, ask, open: undefined, links: "site" as const };
}
