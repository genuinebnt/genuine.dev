"use client";

import { useState } from "react";
import type { WikiHistoryEntry } from "../../lib/api";
import { changeLabel, shortDay } from "../../lib/wiki";

/** How many edits the panel shows before "all n" opens the rest. */
const SHOWN = 3;

/** The Wiki board's History panel: the latest edits, and all of them on request. */
export default function WikiHistory({ entries }: { entries: WikiHistoryEntry[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? entries : entries.slice(0, SHOWN);
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>History</span>
        {entries.length > SHOWN && (
          <button type="button" aria-expanded={all} onClick={() => setAll((open) => !open)}>
            {all ? "latest" : `all ${entries.length}`}
          </button>
        )}
      </h5>
      <div className="ly-kv">
        {shown.map((entry, i) => (
          <div key={`${entry.date}-${i}`}>
            <span>{shortDay(entry.date)}</span>
            <b>{changeLabel(entry)}</b>
          </div>
        ))}
      </div>
    </section>
  );
}
