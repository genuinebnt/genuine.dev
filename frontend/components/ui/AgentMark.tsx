"use client";

import LineIcon from "./LineIcon";

export type AgentMarkState = "idle" | "thinking" | "working" | "needs-you" | "done";

const STATE_WORD: Record<AgentMarkState, string> = {
  idle: "Idle",
  thinking: "Thinking",
  working: "Working",
  "needs-you": "Needs you",
  done: "Done",
};

const RING_RADIUS = 12;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/**
 * The assistant's one mark with its five states (M276): idle ✦, thinking (a shimmer), working (a ring
 * counting steps), needs you (an amber dot) and done (a tick that fades). Every card, row, chip and tray that
 * shows the assistant uses it. Under Reduce motion it is a still glyph and the state is written in words.
 */
export default function AgentMark({ state, step = 0, steps = 0 }: { state: AgentMarkState; step?: number; steps?: number }) {
  const offset = RING_LENGTH * (1 - (steps > 0 ? Math.min(step, steps) / steps : 0));
  const word = state === "working" && steps > 0 ? `${STATE_WORD.working} ${step} of ${steps}` : STATE_WORD[state];
  return (
    <span className="k-mark" data-state={state} role="img" aria-label={`Assistant: ${word}`}>
      {state === "working" ? (
        <svg className="k-mark-ring" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <circle cx="14" cy="14" r={RING_RADIUS} stroke="var(--line2)" strokeWidth="3" />
          <circle className="k-mark-arc" cx="14" cy="14" r={RING_RADIUS} stroke="var(--vio)" strokeWidth="3" strokeLinecap="round" strokeDasharray={RING_LENGTH} strokeDashoffset={offset} />
          {steps > 0 && (
            <text x="14" y="18" textAnchor="middle">
              {step}/{steps}
            </text>
          )}
        </svg>
      ) : (
        <span className="k-mark-glyph" aria-hidden="true">
          {state === "done" ? <LineIcon name="check" size={16} /> : "✦"}
        </span>
      )}
      {state === "needs-you" && <i className="k-mark-dot" aria-hidden="true" />}
      {state !== "idle" && (
        <span className="k-mark-word" aria-hidden="true">
          {word}
        </span>
      )}
    </span>
  );
}
