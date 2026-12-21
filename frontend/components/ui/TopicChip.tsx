import Link from "next/link";
import type { CSSProperties } from "react";

/**
 * The one topic chip (board 42, M454): a 34 px pill in the topic colour with a count badge and a solid
 * selected state. A link when it has an `href` (the Topic page's switcher), a toggle button otherwise (the
 * filter bars). Under 700 px a chip that carries a count shrinks to dot and count; the selected one keeps its name.
 */
export default function TopicChip({
  label,
  color,
  count,
  selected = false,
  href,
  onClick,
}: {
  label: string;
  color: string;
  count?: number;
  selected?: boolean;
  href?: string;
  onClick?: () => void;
}) {
  const className = `topic-chip${selected ? " on" : ""}`;
  const style = { "--c": color } as CSSProperties;
  const content = (
    <>
      <span className="nm">{label}</span>
      {count !== undefined && <em>{count}</em>}
    </>
  );
  const counted = count !== undefined ? "" : undefined;
  if (href) {
    return (
      <Link className={className} href={href} style={style} aria-current={selected ? "true" : undefined} data-counted={counted}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" className={className} style={style} aria-pressed={selected} onClick={onClick} data-counted={counted}>
      {content}
    </button>
  );
}
