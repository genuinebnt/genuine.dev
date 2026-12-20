import type { ReactNode } from "react";

/**
 * What a container shows when it has nothing (M225, M156): what is missing, why, and one button that fixes it.
 * One component for every list, panel and tab, so no screen draws its own empty box.
 */
export default function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="k-empty">
      <h4>{title}</h4>
      <p>{text}</p>
      {action}
    </div>
  );
}
