"use client";

import { useState } from "react";
import { useNow } from "../../../../hooks/useNow";
import { clockText } from "../../../../lib/agent/progress";
import { choose, DEPTHS, MAKES, type Choices, type Depth, type Job, type Make } from "../../../../lib/drafting";
import { areaProps } from "../../../../lib/fieldKinds";
import { failureWords } from "../../../../lib/failureWords";
import ErrorNote from "../../../ui/ErrorNote";

function Picks<T extends string>({ label, options, value, onPick, disabled, says }: { label: string; options: { id: T; label: string }[]; value: T | null; onPick: (id: T) => void; disabled: boolean; says?: string }) {
  return (
    <div className="ask">
      <span className="lab">{label}</span>
      <div className="row" role="group" aria-label={label}>
        {options.map((option) => (
          <button key={option.id} type="button" className={`k-chip${value === option.id ? " on" : ""}`} aria-pressed={value === option.id} disabled={disabled} onClick={() => onPick(option.id)}>
            {option.label}
          </button>
        ))}
      </div>
      {says && <span className="sub">{says}</span>}
    </div>
  );
}

/** The few choices before the plan, with the assistant's guesses already picked. */
export default function Questions({ job, onJob }: { job: Job; onJob: (job: Job) => void }) {
  const [make, setMake] = useState<Make | null>(job.chosen);
  const [audience, setAudience] = useState(job.audiences[0] ?? "");
  const [depth, setDepth] = useState<Depth>("deep");
  const [notes, setNotes] = useState("");
  const [asked, setAsked] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const now = useNow(asked !== null);
  const busy = asked !== null;

  const plan = async (choices: Choices) => {
    setAsked(Date.now());
    setProblem(null);
    try {
      onJob(await choose(job.id, choices));
    } catch (error) {
      setProblem(failureWords(error, "The plan couldn't be made."));
      setAsked(null);
    }
  };

  return (
    <div className="dj" role="group" aria-label={`Choices for ${job.idea}`}>
      <Picks label="Make" options={MAKES} value={make} onPick={setMake} disabled={busy} />
      {job.audiences.length > 0 && <Picks label="For" options={job.audiences.map((name) => ({ id: name, label: name }))} value={audience} onPick={setAudience} disabled={busy} />}
      <Picks label="Depth" options={DEPTHS} value={depth} onPick={setDepth} disabled={busy} says={DEPTHS.find((one) => one.id === depth)?.says} />
      <div className="ask">
        <label className="lab" htmlFor={`dj-notes-${job.id}`}>
          Anything of yours to build on? Optional
        </label>
        <textarea
          {...areaProps("text")}
          id={`dj-notes-${job.id}`}
          className="k-inp"
          rows={3}
          value={notes}
          disabled={busy}
          placeholder="An incident, a number, an opinion, or paste notes. I never invent these."
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>
      {problem && <ErrorNote>{problem}</ErrorNote>}
      <div className="row dj-acts">
        <button type="button" className="k-btn go" disabled={busy} onClick={() => void plan({ make, audience, depth, notes })}>
          {busy ? `Planning… ${clockText(now - asked)}` : "Show me the plan"}
        </button>
        <button type="button" className="k-btn" disabled={busy} onClick={() => void plan({ make: null, audience: "", depth: "deep", notes })}>
          Just decide for me
        </button>
      </div>
    </div>
  );
}
