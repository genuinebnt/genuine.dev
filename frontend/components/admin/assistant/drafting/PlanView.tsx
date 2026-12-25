"use client";

import { useState } from "react";
import { aboutWords, blocksOf, sectionsOf, startJob, type Job, type Part } from "../../../../lib/drafting";
import Chevron from "../Chevron";
import { failureWords } from "../../../../lib/failureWords";
import { plural } from "../../../../lib/plural";
import ErrorNote from "../../../ui/ErrorNote";

const MADE_AS = { series: "series", article: "article", wiki: "wiki pages" } as const;

function SectionList({ part }: { part: Part }) {
  return (
    <ul className="list">
      {part.sections.map((section) => (
        <li key={section.title}>
          {section.title}
          {section.blocks.length > 0 && <span className="sub"> · {section.blocks.join(", ")}</span>}
        </li>
      ))}
    </ul>
  );
}

/** The plan to say yes to: each part, what a reader gets from it and what carries it. */
export default function PlanView({ job, onJob }: { job: Job; onJob: (job: Job) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const sections = sectionsOf(job).length;
  const many = job.parts.length > 1;

  const start = async (parts: "first" | "all") => {
    setBusy(true);
    setProblem(null);
    try {
      onJob(await startJob(job.id, parts));
    } catch (error) {
      setProblem(failureWords(error, "It couldn't be started."));
      setBusy(false);
    }
  };

  return (
    <>
      <div className="dj" role="group" aria-label="The plan">
        <div className="top">
          <h5>{job.title}</h5>
          <span className="sub">
            {MADE_AS[job.make]} · {many ? plural(job.parts.length, job.make === "wiki" ? "page" : "part") : plural(sections, "section")} · {aboutWords(job)} · drafts only
          </span>
        </div>
        {many ? (
          job.parts.map((part, index) => (
            <div className="part" key={part.title}>
              <button type="button" className="pt" aria-expanded={open === index} onClick={() => setOpen(open === index ? null : index)}>
                <span className="n">{index + 1}</span>
                <b>{part.title}</b>
                <span className="sub">{plural(part.sections.length, "section")}</span>
                <Chevron />
              </button>
              {part.promise && <p className="why">{part.promise}</p>}
              {/* Open, every section names its own blocks; closed, the part names them all. */}
              {open === index ? (
                <SectionList part={part} />
              ) : (
                <div className="row blks">
                  {blocksOf(part).map((block) => (
                    <span className="blk" key={block}>
                      {block}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))
        ) : (
          // One piece is its sections: its title is the plan's.
          <div className="part">
            {job.parts[0].promise && <p className="why">{job.parts[0].promise}</p>}
            <SectionList part={job.parts[0]} />
          </div>
        )}
        <div className="part">
          <span className="lab">Also made</span>
          <div className="row">
            <span className="blk">summaries and tags</span>
            {job.topic && <span className="blk">topic: {job.topic}</span>}
            {job.make === "series" && <span className="blk">the series linking its parts</span>}
          </div>
        </div>
        <p className="note">
          I write from what I know of public docs, papers and RFCs, and from what you tell me. A claim I am not sure of gets a <b>TODO: check this</b> line. Your own experience and measurements stay as <b>TODO: you</b>.
        </p>
        {problem && <ErrorNote>{problem}</ErrorNote>}
        <div className="row dj-acts">
          <button type="button" className="k-btn go" disabled={busy} onClick={() => void start("all")}>
            {many ? `Write all ${plural(job.parts.length, job.make === "wiki" ? "page" : "part")}` : "Write it"}
          </button>
          {many && (
            <button type="button" className="k-btn" disabled={busy} onClick={() => void start("first")}>
              Write {job.make === "wiki" ? "page" : "part"} 1 first
            </button>
          )}
          <span className="sp" />
          <span className="sub">about {plural(sections, "model call")} · runs without this tab</span>
        </div>
      </div>
      <p className="hint">Or type what to change: “drop the last part”, “more diagrams”, “for beginners”. One yes covers every draft in the plan.</p>
    </>
  );
}
