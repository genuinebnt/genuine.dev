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

/** The posts a regular card lists under its lead; a lead card lists three. */
const CARD_ROWS = 2;
const LEAD_ROWS = 3;

/**
 * One topic card (docs/redesign board 47, option B), the same on Home and on the Topics index: a wash of the topic's
 * colour with its name and post count, the newest post as the lead, the read share at the foot.
 *
 * On a phone every card but the first folds into one row that opens in place. `home` makes the posts links; `index` makes
 * the whole card open the topic and swaps the rows under the lead for the topic's series and minutes, tags included.
 * The `lead` card (board 48) is the busiest topic: as wide as the page, three columns on a wide screen (the topic,
 * its newest post, what else is in it) and the regular card's order when narrow.
 */
export default function TopicCardView({
  card,
  variant,
  lead: isLead = false,
  defaultOpen = true,
}: {
  card: TopicCard;
  variant: "home" | "index";
  lead?: boolean;
  /** On a phone: whether the card starts unfolded. */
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
  const [newest, ...rest] = card.recent;
  const rows = isLead ? rest.slice(0, LEAD_ROWS) : isHome ? rest.slice(0, CARD_ROWS) : [];
  const unseen = card.count - card.recent.slice(0, 1 + rows.length).length;
  const fold = phone && <button type="button" className="tc-chev" aria-label={`Fold ${card.label}`} aria-expanded onClick={() => setOpen(false)} />;
  const rowList = (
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
  );
  const meta = !isHome && (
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
  );
  const head = (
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
        {fold}
      </div>
      {card.description && <p className="tc-why">{card.description}</p>}
    </div>
  );
  const readMeter = (
    <div className="tc-read">
      <Meter flat label={readLabel} fraction={card.count === 0 ? 0 : read / card.count} />
    </div>
  );

  if (phone && !open) {
    return (
      <button type="button" className="tc-fold" style={style} aria-expanded={false} onClick={() => setOpen(true)}>
        <i className="dot" />
        <b>{card.label}</b>
        <span>{readLabel}</span>
        <u aria-hidden />
      </button>
    );
  }

  if (isLead) {
    return (
      <article className={`tc tc-${variant} tc-top`} style={style}>
        <div className="tc-l1">
          {head}
          {meta}
          {readMeter}
        </div>
        <div className="tc-l2">{newest && <Lead post={newest} variant={variant} />}</div>
        <div className="tc-l3">
          {rows.length > 0 && <div className="tc-nx">Also in {card.label}</div>}
          {rowList}
          {isHome ? (
            <Link className="tc-open" href={`/topics/${card.key}`}>
              Open {card.label}
              {unseen > 0 && <em>{unseen} more</em>}
            </Link>
          ) : (
            unseen > 0 && <div className="tc-open"><em>{unseen} more</em></div>
          )}
        </div>
      </article>
    );
  }

  return (
    <article className={`tc tc-${variant}`} style={style}>
      {head}
      {meta}
      {newest && <Lead post={newest} variant={variant} />}
      {rows.length > 0 && rowList}
      {readMeter}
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
