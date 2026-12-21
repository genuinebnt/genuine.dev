"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { HeaderPlace } from "../header/HeaderPlace";
import { Typeahead } from "../ui/Typeahead";
import TopicGrid from "./TopicGrid";
import { searchTopics, shortDate, splitForIndex, type TopicCard, type TopicSearchHit, type TopicSort } from "../../lib/topicPage";

const SORTS: { value: TopicSort; label: string }[] = [
  { value: "posts", label: "Most posts" },
  { value: "newest", label: "Newest" },
  { value: "az", label: "A–Z" },
];

const sortHref = (sort: TopicSort) => (sort === "posts" ? "/topics" : `/topics?sort=${sort}`);

/**
 * Every topic (docs/redesign boards 44, 47, 48 and 49): the busiest as the lead card and the rest as cards in even
 * rows; past eight topics only the four biggest stay cards and the others are index rows, so the page stays short
 * however many topics there are. A search field finds topics and tags. The sort lives in the address so a link keeps it.
 */
export default function TopicIndex({ cards, sort, postCount, seriesCount }: { cards: TopicCard[]; sort: TopicSort; postCount: number; seriesCount: number }) {
  const [query, setQuery] = useState("");
  const field = useRef<HTMLInputElement>(null);
  // "/" jumps to the search field from anywhere on the page that is not already a field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.key !== "/" || event.metaKey || event.ctrlKey || target?.closest("input, textarea, select, [contenteditable]")) return;
      event.preventDefault();
      field.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const suggestions = useMemo(
    () => [
      ...cards.map((card) => ({ value: card.label, detail: "topic", keywords: card.tags })),
      ...cards.flatMap((card) => card.tagCounts.slice(0, 6).map(({ tag }) => ({ value: `#${tag}`, detail: card.label }))),
    ],
    [cards],
  );
  const searching = query.trim() !== "";
  const found = useMemo(() => searchTopics(cards, query), [cards, query]);
  const { cards: cardTopics, rows } = splitForIndex(cards);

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
          <div className="topic-q">
            <svg viewBox="0 0 24 24" aria-hidden>
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4-4" />
            </svg>
            <Typeahead
              ref={field}
              placeholder="Find a topic or a tag"
              aria-label="Find a topic or a tag"
              value={query}
              onChange={setQuery}
              items={suggestions}
              recentScope="topics"
            />
            <kbd aria-hidden>/</kbd>
          </div>
          <div className="k-seg" role="group" aria-label="Sort topics">
            {SORTS.map((option) => (
              <Link key={option.value} href={sortHref(option.value)} className={option.value === sort ? "on" : ""} aria-current={option.value === sort ? "true" : undefined} replace>
                {option.label}
              </Link>
            ))}
          </div>
        </div>
        <span className="topic-cap">
          {postCount} posts · {seriesCount} series
        </span>
      </section>

      {searching ? (
        <SearchResults query={query} found={found} onClear={() => setQuery("")} />
      ) : (
        <>
          <TopicGrid cards={cardTopics} variant="index" />
          {rows.length > 0 && (
            <section className="tc-more">
              <h2 className="tc-sec">
                All topics<span>the other {rows.length}{sort === "az" ? ", A–Z" : ""}</span>
              </h2>
              <TopicRows cards={rows} letters={sort === "az"} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

function SearchResults({ query, found, onClear }: { query: string; found: { topics: TopicCard[]; tags: TopicSearchHit[] }; onClear: () => void }) {
  const total = found.topics.length + found.tags.length;
  if (total === 0) {
    return (
      <div className="tc-none">
        <b>No topic or tag matches “{query.trim()}”.</b>
        <p>Topics are added in Settings and appear here once they have a post.</p>
        <button type="button" className="k-btn" onClick={onClear}>
          Clear search
        </button>
      </div>
    );
  }
  return (
    <>
      <p className="tc-status">
        {total} {total === 1 ? "match" : "matches"} for “{query.trim()}”: {found.topics.length} {found.topics.length === 1 ? "topic" : "topics"}, {found.tags.length} {found.tags.length === 1 ? "tag" : "tags"}
        <button type="button" onClick={onClear}>
          Clear search
        </button>
      </p>
      {found.topics.length > 0 && (
        <section className="tc-more">
          <h2 className="tc-sec">Topics</h2>
          <TopicRows cards={found.topics} />
        </section>
      )}
      {found.tags.length > 0 && (
        <section className="tc-more">
          <h2 className="tc-sec">Tags</h2>
          <ul className="tc-ix">
            {found.tags.map((hit) => (
              <li key={hit.tag} style={{ "--c": hit.color } as CSSProperties}>
                <Link className="tc-ix-row" href={`/topics?tag=${encodeURIComponent(hit.tag)}`}>
                  <i className="dot" />
                  <b>#{hit.tag}</b>
                  <span>
                    {hit.count} {hit.count === 1 ? "post" : "posts"}
                  </span>
                  <p>Most in {hit.topicLabel}</p>
                  <small>tag</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** One line per topic: colour, name, what it is about, how many posts and when the newest came. */
function TopicRows({ cards, letters = false }: { cards: TopicCard[]; letters?: boolean }) {
  let previous = "";
  return (
    <ul className="tc-ix">
      {cards.map((card) => {
        const letter = card.label.charAt(0).toUpperCase();
        const heading = letters && letter !== previous ? letter : null;
        previous = letter;
        return (
          <Fragment key={card.key}>
            {heading && (
              <li className="tc-az" aria-hidden>
                {heading}
              </li>
            )}
            <li style={{ "--c": card.color } as CSSProperties}>
              <Link className="tc-ix-row" href={`/topics/${card.key}`}>
                <i className="dot" />
                <b>{card.label}</b>
                <span>
                  {card.count} {card.count === 1 ? "post" : "posts"}
                </span>
                <p>{card.description}</p>
                <small>{card.recent[0]?.date ? `newest ${shortDate(card.recent[0].date)}` : ""}</small>
              </Link>
            </li>
          </Fragment>
        );
      })}
    </ul>
  );
}
