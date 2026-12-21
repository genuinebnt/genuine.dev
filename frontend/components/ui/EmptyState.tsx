import type { ReactNode } from "react";

/**
 * What a container shows when it has nothing (M225, M156): what is missing, why, and one button that fixes it.
 * One component for every list, panel and tab, so no screen draws its own empty box. `className` is for the
 * container's own margin or padding, never for restyling the parts.
 */
export default function EmptyState({ title, text, action, className }: { title: string; text: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={className ? `k-empty ${className}` : "k-empty"}>
      <h4>{title}</h4>
      <p>{text}</p>
      {action}
    </div>
  );
}
