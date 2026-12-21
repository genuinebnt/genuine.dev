"use client";

import Link from "next/link";
import { HeaderPlace } from "../header/HeaderPlace";
import TopicCardView from "./TopicCardView";
import type { TopicCard, TopicSort } from "../../lib/topicPage";

const SORTS: { value: TopicSort; label: string }[] = [
  { value: "posts", label: "Most posts" },
  { value: "newest", label: "Newest" },
  { value: "az", label: "A–Z" },
];

/** With exactly this many topics the first becomes a wide feature card beside a 2 x 2, so no row is left short. */
const FEATURE_COUNT = 5;

const sortHref = (sort: TopicSort) => (sort === "posts" ? "/topics" : `/topics?sort=${sort}`);

/**
 * Every topic as a card (docs/redesign boards 44 and 47): colour, description, what it holds, the reader's progress
 * and the newest post. The whole card opens the topic. The sort lives in the address so a link keeps its order.
 */
export default function TopicIndex({ cards, sort, postCount, seriesCount }: { cards: TopicCard[]; sort: TopicSort; postCount: number; seriesCount: number }) {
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

      <div className={`tc-flow tc-index-grid${cards.length === FEATURE_COUNT ? " tc-five" : ""}`}>
        {cards.map((card, index) => (
          <TopicCardView key={card.key} card={card} variant="index" feature={cards.length === FEATURE_COUNT && index === 0} />
        ))}
      </div>
    </div>
  );
}
