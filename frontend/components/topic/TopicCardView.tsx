"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import Meter from "../ui/Meter";
import { READ_PERCENT, useReadHistory } from "../../lib/readHistory";
import { usePhone } from "../../lib/phone";
import { formatMinutes, shortDate, type TopicCard, type TopicCardPost } from "../../lib/topicPage";
import { postPath } from "../../lib/cmsPages";

/** The tags a card names: more would crowd the line the board gives them. */
const CARD_TAGS = 2;

const minutes = (post: TopicCardPost) => `${post.readingMin} min`;

/**
 * One topic card (docs/redesign board 47, option B), the same on Home and on the Topics index: a wash of the topic's
 * colour with its name and post count, the newest post as the lead, the read share at the foot.
 *
 * `home` makes the posts links and, on a phone, folds every card but the first into one row. `index` makes the whole
 * card open the topic and swaps the two rows under the lead for the topic's series and minutes, tags included;
 * a `feature` card on the index is wide enough to keep those two rows too.
 */
export default function TopicCardView({
  card,
  variant,
  feature = false,
  defaultOpen = true,
}: {
  card: TopicCard;
  variant: "home" | "index";
  feature?: boolean;
  /** Home on a phone: whether the card starts unfolded. */
  defaultOpen?: boolean;
}) {
  // Empty on the server and the first render, so the markup matches before hydration.
  const history = useReadHistory();
  const phone = usePhone();
  const [open, setOpen] = useState(defaultOpen);
  const read = card.slugs.filter((slug) => (history[slug]?.percent ?? 0) >= READ_PERCENT).length;
  const readLabel = card.count > 0 && read === card.count ? "All read" : `${read} of ${card.count} read`;
  const style = { "--c": card.color } as CSSProperties;
  const isHome = variant === "home";
  const [lead, ...rest] = card.recent;
  const rows = isHome || feature ? rest : [];

  if (isHome && phone && !open) {
    return (
      <button type="button" className="tc-fold" style={style} aria-expanded={false} onClick={() => setOpen(true)}>
        <i className="dot" />
        <b>{card.label}</b>
        <span>{readLabel}</span>
        <u aria-hidden />
      </button>
    );
  }

  return (
    <article className={`tc tc-${variant}${feature ? " tc-feature" : ""}`} style={style}>
      <div className="tc-wash">
        <div className="tc-hd">
          <i className="dot" />
          <Link className="tc-name" href={`/topics/${card.key}`}>
            {card.label}
          </Link>
          <span className="tc-num">
            <b>{card.count}</b>
            <small>{card.count === 1 ? "post" : "posts"}</small>
          </span>
          {isHome && phone && <button type="button" className="tc-chev" aria-label={`Fold ${card.label}`} aria-expanded onClick={() => setOpen(false)} />}
        </div>
        {card.description && <p className="tc-why">{card.description}</p>}
      </div>
      {!isHome && (
        <div className="tc-meta">
          <span>
            {card.seriesCount > 0 && `${card.seriesCount} series · `}
            {formatMinutes(card.totalMinutes)}
          </span>
          {card.tags.length > 0 && (
            <span className="tc-tags">
              {card.tags.slice(0, CARD_TAGS).map((tag) => (
                <em key={tag}>#{tag}</em>
              ))}
            </span>
          )}
        </div>
      )}
      {lead && <Lead post={lead} variant={variant} />}
      {rows.length > 0 && (
        <ul className="tc-rows">
          {rows.map((post) => (
            <li key={post.slug}>
              {isHome ? (
                <Link href={postPath(post.slug)}>
                  <span className="tc-t">{post.title}</span>
                  <small>{minutes(post)}</small>
                </Link>
              ) : (
                <div>
                  <span className="tc-t">{post.title}</span>
                  <small>{minutes(post)}</small>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="tc-read">
        <Meter flat label={readLabel} fraction={card.count === 0 ? 0 : read / card.count} />
      </div>
    </article>
  );
}

function Lead({ post, variant }: { post: TopicCardPost; variant: "home" | "index" }) {
  const body = (
    <>
      <small>{variant === "home" ? `Newest · ${minutes(post)}` : `Latest${post.date ? ` · ${shortDate(post.date)}` : ""}`}</small>
      <span className="tc-t">{post.title}</span>
      {post.summary && <p>{post.summary}</p>}
    </>
  );
  return variant === "home" ? (
    <Link className="tc-lead" href={postPath(post.slug)}>
      {body}
    </Link>
  ) : (
    <div className="tc-lead">{body}</div>
  );
}
