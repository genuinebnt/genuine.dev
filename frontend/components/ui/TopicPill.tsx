import type { CSSProperties } from "react";

/**
 * The one topic marker in lists, cards and meta lines (board 42, M449): a tinted pill with a dot in the
 * topic colour, the same recipe as `TopicChip` without the count.
 */
export default function TopicPill({ label, color }: { label: string; color: string }) {
  return (
    <span className="topic-pill" style={{ "--c": color } as CSSProperties}>
      {label}
    </span>
  );
}
