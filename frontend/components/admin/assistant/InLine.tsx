import { standingWords } from "../../../lib/agent/line";
import type { RunView } from "../../../lib/agent/reducer";
import type { Turn } from "./useAssistant";

/** How the message at `at` stands with the answer after it: waiting for its turn, taken back, or on its way. */
export function messageState(turns: Turn[], at: number): "waiting" | "unsent" | null {
  const next = turns[at + 1];
  const status = next?.role === "bot" ? next.view.status : null;
  return status === "line" ? "waiting" : status === "unsent" ? "unsent" : null;
}

/** What stands under a message that has no answer yet because every place was taken, with the way out of the line and back into it. */
export default function InLine({ view, onCancel, onAgain, prompt }: { view: RunView; prompt: string; onCancel: () => void; onAgain: () => void }) {
  if (view.status === "unsent") {
    return (
      <button type="button" className="k-btn ag-again" aria-label={`Send it again: ${prompt}`} onClick={onAgain}>
        Send it again
      </button>
    );
  }
  if (!view.line) return null;
  return (
    <div className="ag-line">
      <span role="status">{standingWords(view.line)}</span>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

export const isInLine = (view: RunView) => view.status === "line" || view.status === "unsent";
