import EmptyState from "../ui/EmptyState";

/** Shown in place of content the server did not hand over, so a failure never reads as "nothing here". */
export default function LoadError({ title, reason, onRetry }: { title: string; reason: string; onRetry: () => void }) {
  return (
    <EmptyState
      failed
      title={title}
      text={reason}
      action={
        <button type="button" className="k-btn go" onClick={onRetry}>
          Try again
        </button>
      }
    />
  );
}
