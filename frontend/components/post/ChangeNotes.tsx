"use client";

import { Fragment, useEffect, useState } from "react";
import { Slider } from "../ui/Slider";
import { changeDay, diffPieces, diffSummary, editsHighlight, fetchChangeDiff, parseChangeNote, type ChangeDiff, type ChangeEntry, type DiffHunk } from "../../lib/changes";
import { useHighlights } from "../../lib/highlights";
import { RowsWaiting } from "@/components/ui/Skeleton";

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
      {diffPieces(hunk).map(({ edit, text, code }, i) => {
        const words = code ? <code>{text}</code> : text;
        if (edit === "removed") return <span key={i} className="ai-del">{words}</span>;
        if (edit === "added") return <span key={i} className="ai-ins">{words}</span>;
        return <Fragment key={i}>{words}</Fragment>;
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
      {open && diff?.status === "loading" && <RowsWaiting of="the changes" height={14} />}
      {open && diff?.status === "none" && <p className="chg-note">No diff kept for this note.</p>}
      {open && diff?.status === "failed" && <p className="chg-note">Couldn&apos;t load the changes. Try again in a moment.</p>}
      {open && diff?.status === "ready" && <DiffView slug={slug} diff={diff.diff} />}
    </>
  );
}

/**
 * A post's history (board 29, M266): drag through the updates that kept their diffs, oldest to newest, and the words
 * each one changed show struck and lit. It sits above the list of notes, which stays.
 */
function HistorySlider({ slug, changes }: { slug: string; changes: ChangeEntry[] }) {
  // Oldest first, so dragging right moves toward today.
  const steps = changes.filter((change) => change.has_diff).reverse();
  const [index, setIndex] = useState(steps.length - 1);
  const [diff, setDiff] = useState<DiffState>({ status: "loading" });
  const change = steps[index];

  useEffect(() => {
    if (!change) return;
    let live = true;
    setDiff({ status: "loading" });
    void fetchChangeDiff(change.id).then((result) => {
      if (live) setDiff(result === "none" || result === "failed" ? { status: result } : { status: "ready", diff: result });
    });
    return () => {
      live = false;
    };
  }, [change]);

  if (steps.length < 2 || !change) return null;
  const last = steps.length - 1;
  return (
    <div className="hist" role="group" aria-label="History of this post">
      <Slider label="Revision" min={0} max={last} value={index} onChange={setIndex} valueText={`${changeDay(change.date)}: ${change.note}`} />
      <div className="hist-days">
        <span>{changeDay(steps[0].date)}</span>
        {last > 1 && <span>{changeDay(steps[Math.round(last / 2)].date)}</span>}
        <span>{changeDay(steps[last].date)}</span>
      </div>
      <p className="hist-note">
        <b>{changeDay(change.date)}</b> <ChangeNoteText note={change.note} />
      </p>
      {diff.status === "loading" && <RowsWaiting of="the changes" height={14} />}
      {diff.status === "ready" && <DiffView slug={slug} diff={diff.diff} />}
      {(diff.status === "none" || diff.status === "failed") && <p className="chg-note">The words for this update are not available.</p>}
    </div>
  );
}

/** Every note, newest first, ending with the day it was published. */
export function ChangesList({ slug, changes, published }: { slug: string; changes: ChangeEntry[]; published: string | null }) {
  return (
    <section id="changes" className="ly-pn post-changes" aria-label="What changed">
      <h5 className="ly-pnh">
        <span>What changed</span>
      </h5>
      <HistorySlider slug={slug} changes={changes} />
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
