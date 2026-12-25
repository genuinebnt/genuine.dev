import type { ReactNode } from "react";
import LineIcon from "./LineIcon";

/**
 * What went wrong, where it went wrong: one line under a field, a list or a card that failed (docs/UI-GUIDELINES.md, "Errors"). The
 * words come from `failureWords` and end with what to do; a button after them does it. `warn` is for work that arrived but needs a look.
 * A whole screen that failed is an `EmptyState`, a turn of the assistant a `Notice`, a change that was put back a `RefusedNote`.
 */
export default function ErrorNote({ tone = "error", className, id, children }: { tone?: "error" | "warn"; /** Room the place around it needs, never a look of its own. */ className?: string; id?: string; children: ReactNode }) {
  return (
    <span id={id} className={["k-err", tone === "warn" && "warn", className].filter(Boolean).join(" ")} role="alert">
      <LineIcon name={tone === "warn" ? "warning" : "problem"} size={14} />
      <span>{children}</span>
    </span>
  );
}
