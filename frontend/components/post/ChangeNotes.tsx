import { Fragment } from "react";
import { parseChangeNote, type ChangeEntry } from "../../lib/changes";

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

/** Every note, newest first, ending with the day it was published. */
export function ChangesList({ changes, published }: { changes: ChangeEntry[]; published: string | null }) {
  return (
    <section id="changes" className="ly-pn post-changes" aria-label="What changed">
      <h5 className="ly-pnh">
        <span>What changed</span>
      </h5>
      {changes.map((change) => (
        <div key={change.id} className="chg">
          <b>{changeDay(change.date)}</b>
          <span>
            <ChangeNoteText note={change.note} />
          </span>
        </div>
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
