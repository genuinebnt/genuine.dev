"use client";

import { useSince } from "../../../hooks/useSilence";
import { isGoing, type RunView } from "../../../lib/agent/reducer";
import { runStatus } from "../../../lib/agent/progress";
import { GoOnFromStep, goOnWhereItEnded } from "./GoOn";
import { useKeptSteps } from "./KeptSteps";
import Progress from "./Progress";

/** What the run is doing right now, in words, for the places that have room for nothing else. */
export function nowDoing(view: RunView): string {
  return runStatus(view, { askedAt: 0, heardAt: 0 }).doing;
}

function goOnFrom(view: RunView, call: string) {
  const step = view.steps.find((one) => one.call.id === call);
  return step && view.runId && <GoOnFromStep run={view.runId} step={step} />;
}

/**
 * A chat run as a progress card (board 30): while it goes it says what it is doing and for how long, so a wait is never silent
 * (AGENT-PLAN §53); finished, it is one line with its steps, time and cost that opens to list them.
 */
export default function RunLine({
  view: shown,
  askedAt,
  label,
  words = (text) => text,
  goesOn = true,
  onKeepWaiting,
  onRetry,
  onStop,
}: {
  view: RunView;
  askedAt: number;
  label?: string;
  /** Rewrites what a step is called for the place that shows it: an address as the title of its page. */
  words?: (text: string) => string;
  /** The conversation of this page can be taken up again from a step of this run. */
  goesOn?: boolean;
  /** What the owner may do about a stalled run (board 22d); without them the line only reports it. */
  onKeepWaiting?: () => void;
  onRetry?: () => void;
  onStop?: () => void;
}) {
  const { view, unread, read } = useKeptSteps(shown);
  const heardAt = useSince(view);
  const waitingSince = useSince(view.waiting);
  if (unread) return unread;
  if (view.status !== "streaming" && view.steps.length === 0 && !view.run) return null;

  const branches = goesOn && !isGoing(view);
  const status = runStatus(view, { askedAt, heardAt, waitingSince });
  const named = { ...status, doing: words(status.doing), steps: status.steps.map((step) => ({ ...step, label: words(step.label) })) };

  return (
    <Progress status={named} label={label} onKeepWaiting={onKeepWaiting} onRetry={onRetry} onStop={isGoing(view) ? onStop : undefined} openAtFirst={read} actions={goesOn && goOnWhereItEnded(view)} stepAction={branches ? (id) => goOnFrom(view, id) : undefined}>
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
