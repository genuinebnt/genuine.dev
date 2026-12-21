import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { GraphNode } from "../../lib/api";
import { topicColor } from "../../lib/topic";

const KIND_WORD: Record<string, string> = { post: "article", wiki: "wiki", til: "TIL" };

/**
 * One page as Explore shows it everywhere (Discover's left rail, Graph's panel, a Path's stops, the reading
 * path): title with reading time, a weight bar, the page's own description, its topic and kind.
 * A link when it has an `href`, a button when it has an `onClick`.
 */
export function PageRow({
  node,
  weight = 1,
  href,
  onClick,
  on,
  note,
  tail,
  index = 0,
  scroll,
}: {
  node: GraphNode;
  /** 0 to 1: how much of the bar is filled. */
  weight?: number;
  href?: string;
  onClick?: () => void;
  on?: boolean;
  /** Replaces the description, for a row that says why it is here. */
  note?: ReactNode;
  /** The right end of the tag line: a status word, a "you are here". */
  tail?: ReactNode;
  index?: number;
  scroll?: boolean;
}) {
  const style = { "--c": topicColor(node.topic || undefined), "--i": Math.min(index, 12), "--w": `${Math.round(Math.max(0, Math.min(1, weight)) * 100)}%` } as CSSProperties;
  const body = (
    <>
      <span className="rail-top">
        <span className="rail-t">{node.title}</span>
        <span className="rail-m">{node.reading_min} min</span>
      </span>
      <span className="rail-bar">
        <u />
      </span>
      {(note ?? node.summary) && <span className="rail-why">{note ?? node.summary}</span>}
      <span className="rail-tags">
        {node.topic && <span className="rail-tp">{node.topic}</span>}
        <span className="rail-k">
          {KIND_WORD[node.kind] ?? node.kind}
          {node.degree > 0 && ` · ${node.degree} link${node.degree === 1 ? "" : "s"}`}
        </span>
        {tail && <span className="rail-tail">{tail}</span>}
      </span>
    </>
  );
  const className = `rail-row${on ? " on" : ""}`;
  if (href) {
    return (
      <Link href={href} scroll={scroll} className={className} aria-current={on ? "true" : undefined} style={style}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" className={className} aria-pressed={on} onClick={onClick} style={style}>
      {body}
    </button>
  );
}
