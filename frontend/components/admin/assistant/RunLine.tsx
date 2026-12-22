"use client";

import { useSince } from "../../../hooks/useSilence";
import type { RunView } from "../../../lib/agent/reducer";
import { runStatus } from "../../../lib/agent/progress";
import Progress from "./Progress";

/** What the run is doing right now, in words, for the places that have room for nothing else. */
export function nowDoing(view: RunView): string {
  return runStatus(view, { askedAt: 0, heardAt: 0 }).doing;
}

/**
 * A chat run as a progress card (board 30): while it goes it says what it is doing and for how long, so a wait is never silent
 * (AGENT-PLAN §53); finished, it is one line with its steps, time and cost that opens to list them.
 */
export default function RunLine({
  view,
  askedAt,
  label,
  onKeepWaiting,
  onRetry,
  onStop,
}: {
  view: RunView;
  askedAt: number;
  label?: string;
  /** What the owner may do about a stalled run (board 22d); without them the line only reports it. */
  onKeepWaiting?: () => void;
  onRetry?: () => void;
  onStop?: () => void;
}) {
  const heardAt = useSince(view);
  const waitingSince = useSince(view.waiting);
  if (view.status !== "streaming" && view.steps.length === 0 && !view.run) return null;

  return (
    <Progress status={runStatus(view, { askedAt, heardAt, waitingSince })} label={label} onKeepWaiting={onKeepWaiting} onRetry={onRetry} onStop={onStop}>
      {view.steered && view.steered.length > 0 && (
        <div className="said" aria-label="What you added to this run">
          {view.steered.map((text, index) => (
            <span key={index}>You added: “{text}”</span>
          ))}
        </div>
      )}
    </Progress>
  );
}
