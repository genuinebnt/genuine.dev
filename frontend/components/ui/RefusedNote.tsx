import { REFUSED_COPY } from "../../lib/optimistic";

/** What an item says when the server turned its instant change down (board 33, M358): the item is already back in its place. */
export default function RefusedNote({ reason, onRetry, onDismiss }: { reason?: string | null; onRetry: () => void; onDismiss?: () => void }) {
  return (
    <div className="k-refused" role="alert">
      <b>{REFUSED_COPY}</b>
      <button type="button" onClick={onRetry}>
        Try again
      </button>
      {reason && <span className="why">{reason}</span>}
      {onDismiss && (
        <button type="button" className="x" aria-label="Dismiss" onClick={onDismiss}>
          ✕
        </button>
      )}
    </div>
  );
}
