// The companion's answer: the streamed lines the API sends, the state a reader sees while it arrives, and the
// section citations the model writes as "[§ Heading]".

import type { Heading } from "../api";

/** One line of the API's streamed reply. */
export type StreamEvent = { t: "text"; text: string } | { t: "done" } | { t: "error"; message: string };

/** Splits a streamed body into whole events; a half-received last line waits in `rest` for the next chunk. */
export function takeEvents(buffer: string): { events: StreamEvent[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const events: StreamEvent[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const parsed = JSON.parse(line) as StreamEvent;
      if (parsed.t === "text" || parsed.t === "done" || parsed.t === "error") events.push(parsed);
    } catch {
      // A malformed line is skipped rather than ending the answer.
    }
  }
  return { events, rest };
}

/** Why an answer isn't coming, so each cause gets its own words. */
export type AnswerFailure = "paused" | "off" | "limited" | "failed";

export type AnswerState =
  | { phase: "idle" }
  | { phase: "waiting"; label: string }
  | { phase: "streaming"; label: string; text: string }
  | { phase: "done"; label: string; text: string }
  | { phase: "failed"; reason: AnswerFailure; message: string; partial: string };

export type AnswerAction =
  | { type: "ask"; label: string }
  | { type: "event"; event: StreamEvent }
  | { type: "refused"; reason: AnswerFailure; message: string }
  | { type: "stop" }
  | { type: "clear" };

export function answerReducer(state: AnswerState, action: AnswerAction): AnswerState {
  switch (action.type) {
    case "ask":
      return { phase: "waiting", label: action.label };
    case "clear":
      return { phase: "idle" };
    case "refused":
      return { phase: "failed", reason: action.reason, message: action.message, partial: "" };
    case "stop":
      return state.phase === "streaming" ? { ...state, phase: "done" } : state.phase === "waiting" ? { phase: "idle" } : state;
    case "event": {
      if (state.phase !== "waiting" && state.phase !== "streaming") return state;
      const label = state.label;
      const text = state.phase === "streaming" ? state.text : "";
      const { event } = action;
      if (event.t === "text") return { phase: "streaming", label, text: text + event.text };
      if (event.t === "done") return { phase: "done", label, text };
      return { phase: "failed", reason: "failed", message: event.message, partial: text };
    }
  }
}

/** A stretch of an answer: plain text, or a reference to a section of the post. */
export type AnswerPart = { text: string } | { cite: string; id: string };

const CITATION = /\[§\s*([^\]]+?)\s*\]/g;

/**
 * Splits an answer at its "[§ Heading]" citations. A citation naming a heading the post has
 * becomes a jump; one naming nothing real stays as plain text so nothing links to a made-up section.
 */
export function answerParts(text: string, headings: Heading[]): AnswerPart[] {
  const byName = new Map(headings.map((h) => [h.text.trim().toLowerCase(), h.id]));
  const parts: AnswerPart[] = [];
  let from = 0;
  for (const match of text.matchAll(CITATION)) {
    const id = byName.get(match[1].toLowerCase());
    if (!id) continue;
    if (match.index > from) parts.push({ text: text.slice(from, match.index) });
    parts.push({ cite: match[1], id });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}
