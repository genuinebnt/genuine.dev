import type { ReactNode } from "react";
import LineIcon from "./LineIcon";

/**
 * What a container shows when it has nothing (M225, M156): what is missing, why, and one button that fixes it.
 * One component for every list, panel and tab, so no screen draws its own empty box. `className` is for the
 * container's own margin or padding, never for restyling the parts. `query` is the last line of a list that is really empty, for readers
 * who know SQL: what would have asked for it ("saved", "posts WHERE status = 'draft'"). A list that failed to load has none:
 * it is `failed`, and marked so, because "nothing here" and "could not look" call for different things.
 */
export default function EmptyState({ title, text, action, query, failed = false, className }: { title: string; text: ReactNode; action?: ReactNode; query?: string; failed?: boolean; className?: string }) {
  return (
    <div className={className ? `k-empty ${className}` : "k-empty"}>
      {failed && <LineIcon name="problem" size={20} />}
      <h4>{title}</h4>
      <p>{text}</p>
      {query && (
        <code className="k-sql" aria-hidden="true">
          SELECT * FROM {query}; <i>-- 0 rows (0.02 ms)</i>
        </code>
      )}
      {action}
    </div>
  );
}
