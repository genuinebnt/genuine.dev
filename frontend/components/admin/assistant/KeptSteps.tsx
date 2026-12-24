"use client";

import { useMemo, useState, type ReactNode } from "react";
import { isGoing, type RunView, type Step } from "../../../lib/agent/reducer";
import { keptSteps } from "../../../lib/agent/client";
import { failureWords } from "../../../lib/failureWords";
import Chevron from "./Chevron";

const ENDED: Partial<Record<RunView["status"], string>> = { failed: "Failed", stopped: "Stopped" };

/**
 * An answer read back from its conversation comes without its steps. `unread` is the line that fetches them when it is pressed, and
 * stands in for the run's card until then; once `read`, `view` has them.
 */
export function useKeptSteps(view: RunView): { view: RunView; unread: ReactNode; read: boolean } {
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  // The same view until something changes: what draws it counts how long it has stood still.
  const known = useMemo(() => (steps?.length ? { ...view, steps } : null), [view, steps]);
  const run = view.runId;
  if (!view.stepsUnread || !run || isGoing(view)) return { view, unread: null, read: false };
  if (known) return { view: known, unread: null, read: true };

  async function look(from: string) {
    setSaid("Reading…");
    try {
      const found = await keptSteps(from);
      setSteps(found);
      setSaid(found.length === 0 ? "It used no tools" : null);
    } catch (error) {
      setSaid(failureWords(error, "The steps could not be read. Press to try again."));
    }
  }

  return {
    view,
    read: false,
    unread: (
      <div className="ag-run">
        <button type="button" className="rh" disabled={steps !== null} onClick={() => void look(run)}>
          <b>{ENDED[view.status] ?? "Done"}</b>
          <span className="what">{said ?? "What it did"}</span>
          {steps === null && <Chevron />}
        </button>
        <span className="k-spoken" role="status">
          {said}
        </span>
      </div>
    ),
  };
}
