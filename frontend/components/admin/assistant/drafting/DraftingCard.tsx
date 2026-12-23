"use client";

import { useCallback, useEffect, useState } from "react";
import { onPresence } from "../../../../lib/agent/presence/bus";
import { getJob, type Job } from "../../../../lib/drafting";
import Closable from "../Closable";
import DoneView from "./DoneView";
import PlanView from "./PlanView";
import ProgressView from "./ProgressView";
import Questions from "./Questions";

/** How often the card asks again: often while words are coming, seldom while a pause waits for its time. */
function every(job: Job | null): number | null {
  if (job?.state === "writing") return 1_500;
  return job?.state === "paused" && job.resume_at ? 20_000 : null;
}

/**
 * The one card of a drafting job, in whatever state it is: choices, plan, progress or drafts. The job lives on the server, so
 * the card is the same after a reload. `stamp` changes when the conversation moves on (a suggestion may have reworked it).
 */
export default function DraftingCard({ id, stamp, say }: { id: string; stamp: number; say: (text: string) => void }) {
  const [job, setJob] = useState<Job | null>(null);
  const load = useCallback(async () => {
    try {
      setJob(await getJob(id));
    } catch {
      // Keeps what it showed; the next tick asks again.
    }
  }, [id]);

  useEffect(() => void load(), [load, stamp]);
  const wait = every(job);
  useEffect(() => {
    if (wait === null) return;
    const timer = window.setInterval(() => void load(), wait);
    return () => window.clearInterval(timer);
  }, [load, wait]);
  // An Undo pressed elsewhere takes drafts away: show what stands.
  useEffect(() => onPresence((event) => void (event.t === "journal" && event.run === id && load())), [id, load]);

  if (!job) return null;
  switch (job.state) {
    case "asking":
      return (
        <Closable name={`choices ${id}`} folded={`Waits for your choices: ${job.idea}`}>
          <Questions job={job} onJob={setJob} />
        </Closable>
      );
    case "planned":
      return (
        <Closable name={`outline ${id}`} folded={`Waits for your yes: ${job.title}`}>
          <PlanView job={job} onJob={setJob} />
        </Closable>
      );
    case "done":
      return <DoneView job={job} onJob={setJob} say={say} />;
    default:
      return job.parts.length > 0 ? <ProgressView job={job} onJob={setJob} /> : <p className="ag-cnt">Stopped before a plan was made.</p>;
  }
}
