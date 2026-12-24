"use client";

import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import type { PostItem } from "../../lib/api";
import { PUBLIC_AREAS } from "../../lib/navigation";
import { plural } from "../../lib/plural";
import { READ_PERCENT } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";
import { featureIsOn } from "../../lib/siteFeatures";
import type { Topic } from "../../lib/topic";
import { formatMinutes, splitForIndex, type RankedTopic, type TagCount } from "../../lib/topicPage";
import { DEFAULT_QUERY, writingHref } from "../../lib/writing";
import { FestivalLayer } from "../FestivalLayer";
import { Deck } from "../phone/Deck";
import { PartHead, ReadRing } from "../phone/PageHead";
import { PickDeck } from "../phone/PickDeck";
import { PostRow, type PhonePost, type PickAction } from "../phone/PostParts";
import { SeriesCard } from "../phone/SeriesParts";
import { usePhonePosts } from "../phone/usePhonePosts";
import TopicStack, { Pulse } from "./TopicStack";

const NEWEST_SHOWN = 4;
const TAGS_SHOWN = 10;

type Props = {
  /** The topic as the stack knows it, with the year of posts behind it. */
  topic: RankedTopic;
  /** Every topic, in the stack's order. */
  ranked: RankedTopic[];
  topics: Topic[];
  /** The topic's own, newest first, with their drawings. */
  posts: PostItem[];
  /** Where to begin, in order. */
  path: PostItem[];
  tags: TagCount[];
  series: SeriesRecord[];
  covers: Record<string, ReactNode>;
};

/**
 * One topic on a phone: what it is and how much of it was read, where to start as a deck, its series as a deck, the newest posts, its
 * tags, the other topics and the way to follow it. The numbers, Most read and the neighbourhood are on the desktop's page (`TopicView`).
 */
export function TopicPhone({ topic, ranked, topics, posts, path, tags, series, covers }: Props) {
  const { describe } = usePhonePosts(posts, topics);
  const [everyTag, setEveryTag] = useState(false);
  const isRead = (item: PhonePost) => item.percent >= READ_PERCENT;
  const start = path.map(describe);
  const next = start.find((item) => !isRead(item))?.post.slug;
  const actionOf = (item: PhonePost): PickAction => {
    const resumes = item.percent > 0 && !isRead(item);
    const label = isRead(item) ? "Read again" : resumes ? "Go on" : item.post.slug === next ? "Start here" : "Read";
    return { label: `${label} →`, main: item.post.slug === next, resumes };
  };
  const inTopic = { topic: topic.key };
  const others = splitForIndex(ranked).bands.filter(({ key }) => key !== topic.key);

  return (
    <div className="php" style={{ "--s": PUBLIC_AREAS.writing.color } as CSSProperties}>
      <section className="php-page" aria-label={topic.label}>
        <header className="pa-top tp-top" style={{ "--c": topic.color } as CSSProperties}>
          <div>
            <h1>{topic.label}.</h1>
            <ReadRing read={posts.filter((post) => isRead(describe(post))).length} of={posts.length} color={topic.color} />
          </div>
          {topic.description && <p>{topic.description}</p>}
          <div className="tp-year">
            <Pulse weeks={topic.weeks} />
          </div>
          <p className="pa-facts">
            <span>{plural(topic.count, "post")}</span>
            {series.length > 0 && <span>{series.length} series</span>}
            <span>{formatMinutes(topic.totalMinutes)}</span>
          </p>
        </header>

        <PickDeck title="Start here" items={start} topicSaid startAt={Math.max(0, start.findIndex(({ post }) => post.slug === next))} actionOf={actionOf} />

        {series.length > 0 && (
          <>
            <PartHead aside={<span>{series.length}</span>}>Series</PartHead>
            <Deck label="Series">
              {series.map((entry) => (
                <SeriesCard key={entry.slug} series={entry} cover={covers[entry.slug]} />
              ))}
            </Deck>
          </>
        )}

        {posts.length > path.length && (
          <>
            <PartHead>Newest</PartHead>
            <div className="tp-newest">
              {posts.slice(0, NEWEST_SHOWN).map((post) => (
                <PostRow key={post.slug} item={describe(post)} topicSaid />
              ))}
            </div>
            <Link className="pa-all" href={writingHref(DEFAULT_QUERY, inTopic)}>
              All {posts.length} in {topic.label} →
            </Link>
          </>
        )}

        {tags.length > 0 && (
          <>
            <PartHead>Tags</PartHead>
            <div className="tp-tags">
              {(everyTag ? tags : tags.slice(0, TAGS_SHOWN)).map(({ tag, count }) => (
                <Link key={tag} href={writingHref(DEFAULT_QUERY, { ...inTopic, tag })}>
                  #{tag}
                  {count > 1 && <small>{count}</small>}
                </Link>
              ))}
              {!everyTag && tags.length > TAGS_SHOWN && (
                <button type="button" onClick={() => setEveryTag(true)}>
                  {tags.length - TAGS_SHOWN} more
                </button>
              )}
            </div>
          </>
        )}

        {others.length > 0 && (
          <>
            <PartHead aside={<Link href="/topics">{plural(ranked.length, "topic")} →</Link>}>Other topics</PartHead>
            <TopicStack topics={others} startsClosed />
          </>
        )}

        <div className="tp-follow">
          <span>
            <b>Follow {topic.label}</b>
            <small>{featureIsOn("newsletter") ? "New posts by email or in a reader app" : "New posts in a reader app"}</small>
          </span>
          <Link className="k-btn" href="/follow">
            Follow
          </Link>
        </div>
        <FestivalLayer />
      </section>
    </div>
  );
}
