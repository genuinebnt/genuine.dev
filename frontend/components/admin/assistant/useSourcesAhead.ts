import { useEffect } from "react";
import { loadSources } from "../../../lib/agent/basedOn";
import { endedSteps, type RunView } from "../../../lib/agent/reducer";

/**
 * Asks what a run has read while it still writes its suggestion, so the card comes with its line and does not grow under
 * the owner's finger. A failure is left to the card, which says it.
 */
export function useSourcesAhead(view: RunView) {
  const run = view.runId;
  const steps = endedSteps(view);
  const writing = view.composing?.open === true;
  useEffect(() => {
    if (run && writing) loadSources({ run, steps }).catch(() => undefined);
  }, [run, writing, steps]);
}
