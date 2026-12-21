"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { HeaderPlace } from "../header/HeaderPlace";
import Meter from "../ui/Meter";
import { READ_PERCENT, useReadHistory } from "../../lib/readHistory";
import { formatMinutes, shortDate, type TopicCard, type TopicSort } from "../../lib/topicPage";

const SORTS: { value: TopicSort; label: string }[] = [
  { value: "posts", label: "Most posts" },
  { value: "newest", label: "Newest" },
  { value: "az", label: "A–Z" },
];

const sortHref = (sort: TopicSort) => (sort === "posts" ? "/topics" : `/topics?sort=${sort}`);

/**
 * Every topic as a card (docs/redesign board 44, M464 to M466): colour, description, what it holds, the reader's progress
 * and the newest post. The whole card opens the topic. The sort lives in the address so a link keeps its order.
 */
export default function TopicIndex({ cards, sort, postCount, seriesCount }: { cards: TopicCard[]; sort: TopicSort; postCount: number; seriesCount: number }) {
  // Empty on the server and the first render, so the markup matches before hydration.
  const history = useReadHistory();
  const readIn = (card: TopicCard) => card.slugs.filter((slug) => (history[slug]?.percent ?? 0) >= READ_PERCENT).length;

  return (
    <div className="ly-page topic-index">
      <HeaderPlace tab="Topics" />
      <section className="hero-pn topic-hero">
        <div className="ly-crumb">
          <Link href="/writing">Articles</Link>
          <i>/</i>
          <span>Topics</span>
        </div>
        <h1 className="h-hero">
          <em className="rgb">{cards.length === 1 ? "One topic." : `${cards.length} topics.`}</em>
        </h1>
        <p className="k-lede">Every post sits in one topic. Pick one to read it from the start, with its tags and series beside it.</p>
        <div className="topic-index-bar">
          <span className="topic-cap">
            {postCount} posts · {seriesCount} series
          </span>
          <div className="k-seg" role="group" aria-label="Sort topics">
            {SORTS.map((option) => (
              <Link key={option.value} href={sortHref(option.value)} className={option.value === sort ? "on" : ""} aria-current={option.value === sort ? "true" : undefined} replace>
                {option.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="topic-cards">
        {cards.map((card) => {
          const read = readIn(card);
          return (
            <Link key={card.key} className="topic-card" href={`/topics/${card.key}`} style={{ "--c": card.color } as CSSProperties}>
              <span className="topic-card-hd">
                <i className="dot" />
                <b>{card.label}</b>
                <span className="topic-cap">{read} of {card.count} read</span>
              </span>
              {card.description && <p>{card.description}</p>}
              <span className="topic-cap">
                {card.count} {card.count === 1 ? "post" : "posts"}
                {card.seriesCount > 0 && ` · ${card.seriesCount} series`} · {formatMinutes(card.totalMinutes)}
              </span>
              {card.tags.length > 0 && (
                <span className="topic-card-tags">
                  {card.tags.map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </span>
              )}
              {card.latest && (
                <span className="topic-card-latest">
                  Latest · <b>{card.latest.title}</b> <span className="topic-cap topic-date">{shortDate(card.latest.date)}</span>
                </span>
              )}
              <Meter label={`${read} of ${card.count} read`} fraction={card.count === 0 ? 0 : read / card.count} />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
