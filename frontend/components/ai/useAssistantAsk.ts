"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { answerOf, followQuestion, notStarted, type AskOptions } from "../../lib/agent/ask";
import { sentence } from "../../lib/agent/messages";
import { cancelRun } from "../../lib/agent/client";
import { openAssistant } from "../../lib/agent/dock";
import { emptyView, type RunView } from "../../lib/agent/reducer";
import type { AnswerState } from "../../lib/companion/answer";

type Asked = { label: string; view: RunView; thread: string | null; refused?: string };

/**
 * A card's question to the assistant: the answer as it is written, and `open`, which shows its conversation in the assistant. Each
 * question starts a conversation of its own. The run lives on the server, so leaving the page or asking again only stops
 * listening; its answer stays in the history.
 */
export function useAssistantAsk() {
  const [asked, setAsked] = useState<Asked | null>(null);
  const listening = useRef<AbortController | null>(null);
  useEffect(() => () => listening.current?.abort(), []);

  const ask = useCallback(async (prompt: string, label: string, options: Omit<AskOptions, "thread" | "signal"> = {}) => {
    listening.current?.abort();
    const mine = new AbortController();
    listening.current = mine;
    setAsked({ label, view: { ...emptyView, status: "streaming" }, thread: null });
    try {
      await followQuestion(prompt, { ...options, thread: null, signal: mine.signal }, (view, thread) => {
        if (!mine.signal.aborted) setAsked({ label, view, thread });
      });
    } catch (error) {
      if (!mine.signal.aborted) setAsked((now) => now && { ...now, refused: sentence(notStarted(error)) });
    }
  }, []);

  const clear = useCallback(() => {
    listening.current?.abort();
    setAsked(null);
  }, []);

  const run = asked?.view.runId;
  const stop = useCallback(() => {
    // The stream then brings the run's end; before the run has an id, or when it can't be told, this card stops listening.
    if (run) void cancelRun(run).catch(clear);
    else clear();
  }, [run, clear]);

  const thread = asked?.thread;
  const open = useMemo(() => (thread ? () => openAssistant({ thread }) : undefined), [thread]);

  const answer = useMemo((): AnswerState => {
    if (!asked) return { phase: "idle" };
    if (asked.refused) return { phase: "failed", reason: "failed", message: asked.refused, partial: asked.view.text };
    return answerOf(asked.view, asked.label);
  }, [asked]);

  return { answer, ask, stop, clear, open };
}
