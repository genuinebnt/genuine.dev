"use client";

import { useState } from "react";
import { EXTRAS, runExtra } from "../../../lib/agent/routines";
import { showToast } from "../../../lib/toast";
import { failureWords } from "../../../lib/failureWords";

/**
 * The extras as buttons (board A12): each starts its routine now, by hand. A routine nobody has saved is saved first, switched
 * off, so nothing repeats until it is scheduled on the Workflows screen. The result arrives as a notice.
 */
export default function RoutineButtons() {
  const [busy, setBusy] = useState<string | null>(null);

  const start = async (key: string, label: string) => {
    setBusy(key);
    try {
      const { saved } = await runExtra(key);
      showToast({ text: `Started “${label}”`, detail: saved ? "Saved as a routine, switched off. The result arrives as a notice." : "The result arrives as a notice." });
    } catch (error) {
      showToast({ tone: "error", text: `“${label}” didn’t start`, detail: failureWords(error, undefined) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="ag-rt" aria-label="Routines to run now">
      <b>Run now</b>
      <div>
        {EXTRAS.map((extra) => (
          <button key={extra.key} type="button" className="k-btn" disabled={busy !== null} data-tip={extra.hint} onClick={() => start(extra.key, extra.label)}>
            {busy === extra.key ? "Starting…" : extra.label}
          </button>
        ))}
      </div>
    </section>
  );
}
