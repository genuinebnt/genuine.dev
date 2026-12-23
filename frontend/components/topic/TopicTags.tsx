import type { CSSProperties } from "react";
import Link from "next/link";
import type { TagCount } from "../../lib/topicPage";
import FillBar from "../ui/FillBar";

/** The most tags drawn as bars; the rest are chips. */
const BARS = 7;
const CHIPS = 12;

/**
 * What the topic is made of (board 52): its common tags as bars, the rest as chips. Pointing at one fades every post on
 * the page without it, and pointing at a post lights its tags here. A press opens the filtered list on Articles.
 */
export default function TopicTags({ tags, hrefOf, lit, onPoint }: { tags: TagCount[]; hrefOf: (tag: string) => string; lit: string[] | null; onPoint: (tag: string | null) => void }) {
  const bars = tags.filter(({ count }) => count > 1).slice(0, BARS);
  const chips = tags.slice(bars.length, bars.length + CHIPS);
  const most = tags[0]?.count ?? 1;
  const linkProps = (tag: string) => ({
    href: hrefOf(tag),
    "data-lit": lit?.includes(tag) || undefined,
    onPointerEnter: (event: React.PointerEvent) => event.pointerType === "mouse" && onPoint(tag),
    onFocus: (event: React.FocusEvent) => event.currentTarget.matches(":focus-visible") && onPoint(tag),
    onBlur: () => onPoint(null),
  });
  return (
    <div className="topic-tags" onPointerLeave={() => onPoint(null)}>
      {bars.length > 0 && (
        <ul className="tg-bars">
          {bars.map(({ tag, count }) => (
            <li key={tag}>
              <Link {...linkProps(tag)}>
                <span>#{tag}</span>
                <FillBar fraction={count / most} />
                <b>{count}</b>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {chips.length > 0 && (
        <div className="tg-chips">
          {chips.map(({ tag, count }) => (
            <Link key={tag} {...linkProps(tag)}>
              #{tag}
              {count > 1 && <em>{count}</em>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
