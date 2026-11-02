"use client";

import { DateTimeField } from "@/components/ui/DateTimeField";
import { useState } from "react";
import { isoFromLocalInput, localInputFromIso } from "../../../lib/lifecycle";

/**
 * Asks when to publish: a date and time, then Schedule. Used by a row's menu, the bulk
 * bar and a drop on the board's Scheduled column. The server refuses a past time.
 */
export default function SchedulePrompt({
  label,
  initial,
  onSchedule,
  onCancel,
}: {
  label: string;
  initial: string | null;
  onSchedule: (iso: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(() => localInputFromIso(initial ?? nextNineAm()));
  const iso = isoFromLocalInput(value);
  return (
    <form
      className="lb-menu lb-sched"
      onSubmit={(e) => {
        e.preventDefault();
        if (iso) onSchedule(iso);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
    >
      <span className="k-lab">{label}</span>
      <DateTimeField className="cal-when" value={value} onChange={setValue} ariaLabel="Publish at" autoFocus />
      <div className="cal-acts">
        <button className="k-btn xs go" type="submit" disabled={!iso}>
          Schedule
        </button>
        <button className="k-btn xs ghost" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function nextNineAm(): string {
  const at = new Date();
  at.setDate(at.getDate() + 1);
  at.setHours(9, 0, 0, 0);
  return at.toISOString();
}
