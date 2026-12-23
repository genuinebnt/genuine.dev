"use client";

import ScrollStrip from "../ui/ScrollStrip";
import { useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HeaderPlace } from "../header/HeaderPlace";
import { Typeahead } from "../ui/Typeahead";
import NumberReels from "../ui/NumberReels";
import SearchPanel from "../ui/SearchPanel";
import { KeyHint } from "../KeyHint";
import TopicStack from "./TopicStack";
import { allTags, bestTopicHref, searchTopics, shortDate, splitForIndex, type RankedTopic, type TopicSearchHit, type TopicSort } from "../../lib/topicPage";
import { twoDigits } from "../../lib/dates";

const SORTS: { value: TopicSort; label: string }[] = [
  { value: "posts", label: "Most posts" },
  { value: "newest", label: "Newest" },
  { value: "az", label: "A–Z" },
];

const sortHref = (sort: TopicSort) => (sort === "posts" ? "/topics" : `/topics?sort=${sort}`);

/**
 * Every topic (docs/redesign board 51, with the search of board 49): a stack of numbered rows of which one is
 * open; past eight topics only the first five stay bands and the others are numbered rows, so the page stays short
 * however many topics there are. The numbers follow the sort, which lives in the address so a link keeps it.
 */
export default function TopicIndex({ topics, sort, postCount, seriesCount }: { topics: RankedTopic[]; sort: TopicSort; postCount: number; seriesCount: number }) {
  const [query, setQuery] = useState("");
  const router = useRouter();
  const suggestions = useMemo(
    () => [
      ...topics.map((card) => ({ value: card.label, detail: "topic", keywords: card.tags })),
      ...allTags(topics).map((hit) => ({ value: `#${hit.tag}`, detail: hit.topicLabel })),
    ],
    [topics],
  );
  const searching = query.trim() !== "";
  const found = useMemo(() => searchTopics(topics, query), [topics, query]);
  const { bands, rows } = splitForIndex(topics);

  return (
    <div className="ly-page topic-index">
      <HeaderPlace tab="Topics" />
      <section className="hero-pn topic-hero">
        <div className="ly-crumb">
          <Link href="/writing">Articles</Link>
          <i>/</i>
          <span>Topics</span>
        </div>
        <h1 className="h-hero topic-count" aria-label={`${topics.length} ${topics.length === 1 ? "topic" : "topics"}`}>
          <NumberReels value={topics.length} digits={2} />
          <em className="rgb">{topics.length === 1 ? "topic." : "topics."}</em>
        </h1>
        <p className="k-lede">Every post sits in one topic. Pick one to read it from the start, with its tags and series beside it.</p>
        <div className="topic-index-bar">
          <SearchPanel
            accent="var(--acc)"
            className="topic-find"
            onSubmit={(event) => {
              event.preventDefault();
              const href = bestTopicHref(topics, query);
              if (href) router.push(href);
            }}
          >
            <Typeahead
              placeholder="Find a topic or a tag"
              aria-label="Find a topic or a tag"
              value={query}
              onChange={setQuery}
              items={suggestions}
              recentScope="topics"
              data-page-filter
            />
            <KeyHint>/</KeyHint>
          </SearchPanel>
          <ScrollStrip selected={sort}>
            <div className="k-seg" role="group" aria-label="Sort topics">
              {SORTS.map((option) => (
                <Link key={option.value} href={sortHref(option.value)} className={option.value === sort ? "on" : ""} aria-current={option.value === sort ? "true" : undefined} replace>
                  {option.label}
                </Link>
              ))}
            </div>
          </ScrollStrip>
        </div>
        <span className="topic-cap">
          {postCount} posts · {seriesCount} series
        </span>
      </section>

      {searching ? (
        <SearchResults query={query} found={found} onClear={() => setQuery("")} />
      ) : (
        <>
          <TopicStack topics={bands} />
          {rows.length > 0 && (
            <section className="tc-more">
              <h2 className="tc-sec">
                More topics<span>the other {rows.length}</span>
              </h2>
              <TopicRows topics={rows} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

function SearchResults({ query, found, onClear }: { query: string; found: { topics: RankedTopic[]; tags: TopicSearchHit[] }; onClear: () => void }) {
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
          <TopicRows topics={found.topics} />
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

/** One line per topic, numbered like the stack above. */
function TopicRows({ topics }: { topics: RankedTopic[] }) {
  return (
    <ul className="tc-ix">
      {topics.map((topic) => (
        <li key={topic.key} style={{ "--c": topic.color } as CSSProperties}>
          <Link className="tc-ix-row ranked" href={`/topics/${topic.key}`}>
            <i className="ts-rank" aria-hidden>
              {twoDigits(topic.rank)}
            </i>
            <b>{topic.label}</b>
            <span>
              {topic.count} {topic.count === 1 ? "post" : "posts"}
            </span>
            <p>{topic.description}</p>
            <small>{topic.recent[0]?.date ? `newest ${shortDate(topic.recent[0].date)}` : ""}</small>
          </Link>
        </li>
      ))}
    </ul>
  );
}
