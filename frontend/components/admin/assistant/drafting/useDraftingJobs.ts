"use client";

import { useEffect, useState } from "react";
import { jobsOfRuns } from "../../../../lib/drafting";
import type { Turn } from "../useAssistant";

/** The calls that offer or change a piece; one finishing means there is something new to show. */
const TOOLS = ["drafting.offer", "drafting.suggest"];

/**
 * The drafting jobs the conversation's answers offered, by the run that offered each, and a stamp that grows when a
 * suggestion changes one.
 */
export function useDraftingJobs(turns: Turn[]): { jobs: Map<string, string[]>; stamp: number } {
  const [jobs, setJobs] = useState(new Map<string, string[]>());
  const bots = turns.flatMap((turn) => (turn.role === "bot" && turn.view.runId ? [turn.view] : []));
  const runs = bots.map((view) => view.runId as string).join(",");
  const stamp = bots.reduce((sum, view) => sum + view.steps.filter((step) => TOOLS.includes(step.call.tool) && step.state !== "running").length, 0);

  useEffect(() => {
    if (!runs) {
      setJobs(new Map());
      return;
    }
    let stale = false;
    jobsOfRuns(runs.split(","))
      .then((found) => {
        if (stale) return;
        const byRun = new Map<string, string[]>();
        for (const job of found) {
          if (job.run_id) byRun.set(job.run_id, [...(byRun.get(job.run_id) ?? []), job.id]);
        }
        setJobs(byRun);
      })
      // A card that cannot be looked up is not worth an error under every answer.
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [runs, stamp]);

  return { jobs, stamp };
}
