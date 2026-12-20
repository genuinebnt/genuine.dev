import type { ReactNode } from "react";

/**
 * A dashed card at the end of a list that proposes the next item (board 28, M284). It is a button: a tap makes the
 * suggestion real, and until then nothing has been saved.
 */
export default function GhostCard({ title, source, busy = false, onTake }: { title: ReactNode; source: ReactNode; busy?: boolean; onTake: () => void }) {
  return (
    <button type="button" className="ag-ghost" disabled={busy} onClick={onTake}>
      <span className="k">✦ Suggested</span>
      <b>{title}</b>
      <span className="m">{source}</span>
    </button>
  );
}
