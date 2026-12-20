"use client";

import { useEffect, useState } from "react";
import { handoffLink } from "../../../lib/agent/handoff";
import { progressText, type RunningJob } from "../../../lib/agent/jobs";
import { showToast } from "../../../lib/toast";
import AgentMark from "../../ui/AgentMark";
import QrCode from "../../ui/QrCode";

/**
 * A running job to carry to the other device (board 28, M288): the same progress, and a link or a code that opens the same
 * conversation there. On a phone it offers "Open on desktop", on a desktop "Open on phone".
 */
export default function HandoffCard({ job }: { job: RunningJob }) {
  const [link, setLink] = useState("");
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    if (job.thread) setLink(handoffLink(window.location.origin, job.thread));
    setPhone(window.matchMedia("(max-width: 760px)").matches);
  }, [job.thread]);
  if (!job.thread || !link) return null;
  const copy = async (said: string) => {
    try {
      await navigator.clipboard.writeText(link);
      showToast({ text: said });
    } catch {
      showToast({ text: "The link couldn’t be copied. Select it and copy it by hand.", tone: "error" });
    }
  };
  // The ring has room for two digits a side; a job counting hundreds of parts shows its count in words instead.
  const ringed = job.total !== null && job.total > 0 && job.total <= 99;
  const other = phone ? "desktop" : "phone";
  const send = () => {
    // The system share sheet reaches the other device directly; without one the link is copied for the owner to carry over.
    if (typeof navigator.share === "function") void navigator.share({ url: link, title: job.title }).catch(() => undefined);
    else void copy(`Link copied. Open it on your ${other}.`);
  };
  return (
    <div className="ag-ho" data-tile="handoff" role="group" aria-label={`Open "${job.title}" on your ${other}`}>
      <div className="top">
        <AgentMark state="working" step={ringed ? (job.done ?? 0) : 0} steps={ringed ? (job.total ?? 0) : 0} />
        <div className="who">
          <b>{job.title}</b>
          <small>{job.paused ? "paused" : "running"} · {progressText(job)}</small>
        </div>
        <QrCode value={link} label={`Code that opens this job on your ${other}`} size={96} />
      </div>
      <div className="acts">
        <button type="button" className="k-btn xs" onClick={send}>
          Open on {other}
        </button>
        <button type="button" className="k-btn xs ghost" onClick={() => void copy("Link copied")}>
          Copy link
        </button>
      </div>
    </div>
  );
}
