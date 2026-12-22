"use client";

import { setTrayOpen, useJobs, useTrayOpen } from "../../../lib/agent/jobsStore";

/** Opens the assistant's jobs from inside the assistant, where the header has no room for the button that does. */
export default function JobsChip() {
  const { jobs } = useJobs();
  const tray = useTrayOpen();
  return (
    <button type="button" className="k-chip sm ag-jobs-chip" data-tray-toggle aria-expanded={tray} onClick={() => setTrayOpen(!tray)}>
      Jobs{jobs.running.length > 0 ? ` · ${jobs.running.length}` : ""}
    </button>
  );
}
