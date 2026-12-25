"use client";

import Link from "next/link";
import { useState } from "react";
import { listJournal, changesOf, undoMany, undoSummary } from "../../../../lib/agent/journal";
import { tellPresence } from "../../../../lib/agent/presence/bus";
import { blocksOf, marksOf, moveJob, sectionsOf, wordsOf, type Job } from "../../../../lib/drafting";
import { useConfirm } from "../../../ui/ConfirmDialog";
import { placeHref } from "../../../../lib/editor/placeHref";
import { failureWords } from "../../../../lib/failureWords";
import { plural } from "../../../../lib/plural";

/** What a finished job left: its drafts, what needs a look, things to ask next and one Undo for the lot. */
export default function DoneView({ job, onJob, say }: { job: Job; onJob: (job: Job) => void; say: (text: string) => void }) {
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; warn: boolean } | null>(null);

  const words = job.parts.reduce((sum, part) => sum + wordsOf(part), 0);
  const marks = job.parts.reduce((sum, part) => sum + marksOf(part), 0);
  const failed = sectionsOf(job).filter((section) => section.state === "failed").length;
  const marked = job.parts.flatMap((part) => (marksOf(part) > 0 && part.slug ? [{ slug: part.slug }] : []))[0];
  const minutes = job.started_at && job.finished_at ? Math.max(1, Math.round((Date.parse(job.finished_at) - Date.parse(job.started_at)) / 60_000)) : null;
  const page = job.make === "wiki" ? "page" : "part";
  const next = [
    job.parts.length > 1 ? `Make ${page} 2 shorter` : "Make it shorter",
    job.parts.length > 1 ? `Add a diagram to ${page} 1` : "Add a diagram",
    "Check the new drafts for gaps and repeats",
  ];

  const undo = async () => {
    const yes = await confirm({
      title: `Undo “${job.title}”?`,
      body: `This removes the ${plural(job.parts.filter((part) => part.slug).length, "draft")} it wrote. A draft you have edited since is left as it is.`,
      confirmLabel: "Undo the whole run",
      danger: true,
    });
    if (!yes) return;
    setBusy(true);
    try {
      const inEffect = changesOf(await listJournal(job.id)).filter((change) => change.inEffect && change.canUndo);
      const result = await undoMany(inEffect);
      setSaid({ text: undoSummary(result.done, result.skipped), warn: result.skipped.length > 0 });
      tellPresence({ t: "journal", run: job.id, from: "card" });
    } catch (error) {
      setSaid({ text: failureWords(error, "That couldn't be undone."), warn: true });
    }
    setBusy(false);
  };

  const retry = async () => {
    setBusy(true);
    try {
      onJob(await moveJob(job.id, "retry"));
    } catch (error) {
      setSaid({ text: failureWords(error, "That didn't work."), warn: true });
    }
    setBusy(false);
  };

  return (
    <>
      <p>
        {job.parts.length > 1 ? `All ${job.parts.length} ${page}s are saved as drafts${job.make === "series" ? " in the series" : ""}.` : "It is saved as a draft."} Nothing is published.
      </p>
      <div className="dj" role="group" aria-label={job.title}>
        <div className="top">
          <h5>{job.title}</h5>
          <span className="sub">
            {words.toLocaleString("en")} words{minutes !== null && ` · ${minutes} min of writing`}
          </span>
        </div>
        {job.parts.map((part, index) => (
          <div className="draft" key={part.title}>
            <div className="t">
              {/* One piece has its title and its words above. */}
              {job.parts.length > 1 && (
                <>
                  <b>
                    {index + 1} · {part.title}
                  </b>
                  <span className="sub">{wordsOf(part).toLocaleString("en")} words</span>
                </>
              )}
              <span className="sub">{blocksOf(part).join(", ")}</span>
            </div>
            {marksOf(part) > 0 && <span className="flag">{marksOf(part)} to check</span>}
            {part.slug && (
              <Link className="k-btn xs" href={`/admin/edit/${part.slug}`}>
                Open
              </Link>
            )}
          </div>
        ))}
        {failed > 0 && (
          <div className="part row">
            <span className="flag">{plural(failed, "section")} could not be written</span>
            <button type="button" className="k-btn xs" disabled={busy} onClick={() => void retry()}>
              Try those again
            </button>
          </div>
        )}
        <div className="part">
          <span className="lab">Next, or type your own</span>
          <div className="row">
            {next.map((ask) => (
              <button key={ask} type="button" className="k-chip" onClick={() => say(`${ask} (${job.title})`)}>
                {ask}
              </button>
            ))}
          </div>
        </div>
        {said && <p className={`ag-cnt ${said.warn ? "no" : "ok"}`} role="status">{said.text}</p>}
        <div className="row dj-acts">
          {marked && (
            <Link className="k-btn go" href={placeHref(marked.slug, "TODO:")}>
              Go through {plural(marks, "mark")}
            </Link>
          )}
          <span className="sp" />
          <button type="button" className="k-btn" disabled={busy} onClick={() => void undo()}>
            Undo the whole run
          </button>
        </div>
      </div>
    </>
  );
}
