"use client";

import { useState } from "react";
import { chooseDial, DIAL_MEANS, dialLately, DIALS, latelyWords, type Dial, type DialRow, type Lately } from "../../../lib/agent/dials";
import { formatDay } from "../../../lib/dates";
import { failureWords } from "../../../lib/failureWords";
import { Segmented } from "../settings/controls";

const NOT_SAVED = "Not saved. Try again in a moment.";

/**
 * The dial of one kind of change (docs/redesign `Refresh28`, M286): Suggest, Ask me, Do it. A press saves, except on "Do it",
 * which first shows what it would have made without asking lately (docs/AGENT-PLAN.md §42) and waits for a second press.
 */
export function useDialChoice(row: DialRow) {
  /** What it asked lately, read when the owner turns to "Do it"; `null` while it is read or when it could not be. */
  const [weighing, setWeighing] = useState<{ lately: Lately | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(dial: Dial) {
    setError(null);
    try {
      await chooseDial(row.tool, dial);
      setWeighing(null);
    } catch (refused) {
      setError(failureWords(refused, NOT_SAVED));
    }
  }

  function pick(dial: Dial) {
    if (dial !== "do") return void save(dial);
    if (row.dial === "do") return;
    setError(null);
    setWeighing({ lately: null });
    // The choice can be made without the count, so nothing is said when it can't be read.
    dialLately(row.tool).then((lately) => setWeighing((open) => open && { lately }), () => {});
  }

  return {
    error,
    dial: (
      <Segmented label={`${row.label}: what it may do alone`} value={weighing ? "do" : row.dial} options={DIALS} onChange={pick} color="var(--vio)" />
    ),
    question: weighing && <BeforeDoing lately={weighing.lately} onYes={() => void save("do")} onNo={() => setWeighing(null)} />,
  };
}

function BeforeDoing({ lately, onYes, onNo }: { lately: Lately | null; onYes: () => void; onNo: () => void }) {
  return (
    <div className="dial-ask" role="group" aria-label="Before it does this alone">
      <p>
        {DIAL_MEANS.do} It still asks when it has read words you did not write. {lately && latelyWords(lately)}
      </p>
      {lately && lately.without_asking.length > 0 && (
        <>
          <p>These would have been made without asking:</p>
          <ul>
            {lately.without_asking.map((one) => (
              <li key={`${one.run_id} ${one.asked_at}`}>
                <b>{one.question || one.conversation}</b>
                <small>
                  {formatDay(one.asked_at, { local: true })} · you said {one.allowed ? "yes" : "no"}
                </small>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="k-ai-acts">
        <button type="button" className="go" onClick={onYes}>
          Do it from now on
        </button>
        <button type="button" onClick={onNo}>
          Keep asking me
        </button>
      </div>
    </div>
  );
}
