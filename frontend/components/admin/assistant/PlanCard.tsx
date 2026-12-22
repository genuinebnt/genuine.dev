import { usualCost, usualRange } from "../../../lib/agent/estimate";
import type { Estimate } from "../../../lib/agent/estimate";

/**
 * Under a plan the assistant wrote because "Plan first" was on: what it would take, and the choice to run it or leave it
 * (docs/redesign board 22h). Changing the plan is typing in the box; the run only continues on Run the plan.
 */
export default function PlanCard({ estimate, busy, onRun }: { estimate?: Estimate | null; busy: boolean; onRun: () => void }) {
  return (
    <div className="ag-plan" role="group" aria-label="The plan">
      <span className="m">
        {estimate ? `Runs usually take ${usualRange(estimate)} and cost ${usualCost(estimate)}.` : "Nothing has run yet. Not enough history to say how long this takes."}
        {" "}Say what to change in the box, or run it as it is.
      </span>
      <button type="button" className="k-btn xs go" disabled={busy} onClick={onRun}>
        Run the plan
      </button>
    </div>
  );
}
