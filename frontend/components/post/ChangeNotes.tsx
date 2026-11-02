"use client";

import { Fragment, useState } from "react";
import { diffSummary, editsHighlight, fetchChangeDiff, parseChangeNote, type ChangeDiff, type ChangeEntry, type DiffHunk } from "../../lib/changes";
import { useHighlights } from "../../lib/highlights";

/** "Oct 31", as the board dates changes; `day` is `YYYY-MM-DD`. */
export function changeDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function ChangeNoteText({ note }: { note: string }) {
  return (
    <>
      {parseChangeNote(note).map((piece, i) => {
        if (piece.kind === "code") return <code key={i}>{piece.text}</code>;
        if (piece.kind === "del") return <span key={i} className="ai-del">{piece.text}</span>;
        if (piece.kind === "ins") return <span key={i} className="ai-ins">{piece.text}</span>;
        return <Fragment key={i}>{piece.text}</Fragment>;
      })}
    </>
  );
}

const HUNK_CLASS: Record<DiffHunk["kind"], string> = { changed: "ch", added: "add", removed: "rm" };

function HunkView({ hunk, flagged }: { hunk: DiffHunk; flagged: boolean }) {
  return (
    <div className={`hk ${HUNK_CLASS[hunk.kind]}`}>
      {hunk.segments.map((segment, i) => {
        if (segment.edit === "removed") return <span key={i} className="ai-del">{segment.text}</span>;
        if (segment.edit === "added") return <span key={i} className="ai-ins">{segment.text}</span>;
        return <Fragment key={i}>{segment.text}</Fragment>;
      })}
      {flagged && <span className="flag">you highlighted this</span>}
    </div>
  );
}

function DiffView({ slug, diff }: { slug: string; diff: ChangeDiff }) {
  const quotes = useHighlights()
    .filter((highlight) => highlight.slug === slug)
    .map((highlight) => highlight.quote);
  return (
    <div className="diff">
      <div className="dh">{diffSummary(diff)}</div>
      {diff.hunks.map((hunk, i) => (
        <HunkView key={i} hunk={hunk} flagged={editsHighlight(hunk, quotes)} />
      ))}
      {diff.truncated && <div className="gap">More paragraphs changed than are shown here.</div>}
    </div>
  );
}

type DiffState = { status: "loading" } | { status: "none" } | { status: "failed" } | { status: "ready"; diff: ChangeDiff };

/** One note, with "Show changes" when the versions it compared were kept. */
function ChangeRow({ slug, change }: { slug: string; change: ChangeEntry }) {
  const [diff, setDiff] = useState<DiffState | null>(null);
  const [open, setOpen] = useState(false);
  const toggle = async () => {
    setOpen(!open);
    if (open || diff?.status === "ready") return;
    setDiff({ status: "loading" });
    const result = await fetchChangeDiff(change.id);
    setDiff(result === "none" || result === "failed" ? { status: result } : { status: "ready", diff: result });
  };
  return (
    <>
      <div className="chg">
        <b>{changeDay(change.date)}</b>
        <span>
          <ChangeNoteText note={change.note} />
          {change.has_diff && (
            <button className="show" type="button" aria-expanded={open} onClick={() => void toggle()}>
              {open ? "Hide changes" : "Show changes"}
            </button>
          )}
        </span>
      </div>
      {open && diff?.status === "loading" && <p className="chg-note">Loading…</p>}
      {open && diff?.status === "none" && <p className="chg-note">No diff kept for this note.</p>}
      {open && diff?.status === "failed" && <p className="chg-note">Couldn&apos;t load the changes. Try again in a moment.</p>}
      {open && diff?.status === "ready" && <DiffView slug={slug} diff={diff.diff} />}
    </>
  );
}

/** Every note, newest first, ending with the day it was published. */
export function ChangesList({ slug, changes, published }: { slug: string; changes: ChangeEntry[]; published: string | null }) {
  return (
    <section id="changes" className="ly-pn post-changes" aria-label="What changed">
      <h5 className="ly-pnh">
        <span>What changed</span>
      </h5>
      {changes.map((change) => (
        <ChangeRow key={change.id} slug={slug} change={change} />
      ))}
      {published && (
        <div className="chg">
          <b>{changeDay(published)}</b>
          <span>Published.</span>
        </div>
      )}
    </section>
  );
}
