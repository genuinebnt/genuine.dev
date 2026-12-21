import { REFUSED_COPY } from "../../lib/optimistic";

/** What an item says when the server turned its instant change down (board 33, M358): the item is already back in its place. */
export default function RefusedNote({ reason, onRetry }: { reason?: string | null; onRetry: () => void }) {
  return (
    <div className="k-refused" role="alert" data-tile="refused-note">
      <b>{REFUSED_COPY}</b>
      <button type="button" onClick={onRetry}>
        Try again
      </button>
      <span className="why">{reason ?? "kept its place"}</span>
    </div>
  );
}
