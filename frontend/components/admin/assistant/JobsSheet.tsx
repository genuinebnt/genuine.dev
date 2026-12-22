"use client";

import { headline } from "../../../lib/agent/jobs";
import { setTrayOpen, useJobs, useTrayOpen } from "../../../lib/agent/jobsStore";
import Sheet from "../../ui/Sheet";
import { JobsList } from "./JobsTray";

const close = () => setTrayOpen(false);

/** The assistant's jobs on a phone: the tray's list in a sheet, which can open over the assistant's own. */
export default function JobsSheet() {
  const { jobs, failed, loaded } = useJobs();
  return (
    <Sheet open={useTrayOpen()} onClose={close} title="Assistant jobs" aside={<span className="cap">{headline(jobs)}</span>} className="ag-jobs-sheet">
      <JobsList jobs={jobs} failed={failed} loaded={loaded} onClose={close} />
    </Sheet>
  );
}
