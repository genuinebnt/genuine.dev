"use client";

import { useCallback, useState } from "react";
import { adminGiveJobBack, adminJobScores, type JobScore, type SmallJob } from "@/lib/admin/client";
import { failureWords } from "@/lib/failureWords";
import ErrorNote from "../../ui/ErrorNote";
import { useSettingsRead } from "./draft";

const JOB_NAMES: Record<SmallJob, string> = {
  words: "Text in the editor",
  table: "Tables",
  chart: "Charts",
  drawing: "Drawings",
  block: "Other blocks",
  question: "Chat answers",
  change: "Changes from the chat",
};

/** The kinds of job the light model lost by what the owner turned down, each with the way back. */
export default function JobScores() {
  const [scores, setScores] = useState<JobScore[] | null>(null);
  const [giving, setGiving] = useState<SmallJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  useSettingsRead(useCallback(async () => setScores(await adminJobScores()), []));

  const giveBack = async (job: SmallJob) => {
    setGiving(job);
    setError(null);
    try {
      await adminGiveJobBack(job);
      setScores(await adminJobScores());
    } catch (err) {
      setError(failureWords(err, "It could not be moved back."));
    } finally {
      setGiving(null);
    }
  };

  if (!scores) return null;
  const moved = scores.filter((score) => score.moved);
  return (
    <div className="set-jobs">
      {moved.length === 0 ? (
        <p className="set-note">Nothing has moved to your model so far. A kind of job moves once you turn down 3 of its last 10 answers, with a thumb or with Discard.</p>
      ) : (
        <>
          <p className="set-note">Your model does these now, because of what you turned down:</p>
          <ul>
            {moved.map(({ job, turned_down, decided }) => (
              <li key={job}>
                <div>
                  <b>{JOB_NAMES[job]}</b>
                  <span>
                    {turned_down} of the last {decided} turned down
                  </span>
                </div>
                <button type="button" className="set-btn" disabled={giving !== null} onClick={() => void giveBack(job)} aria-label={`Move ${JOB_NAMES[job].toLowerCase()} back`}>
                  {giving === job ? "Moving…" : "Move back"}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}
    </div>
  );
}
