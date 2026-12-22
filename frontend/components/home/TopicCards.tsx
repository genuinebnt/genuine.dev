import Link from "next/link";
import type { PostItem } from "../../lib/api";
import { plural } from "../../lib/home";
import type { SeriesRecord } from "../../lib/series";
import type { Topic } from "../../lib/topic";
import { buildTopicRail, rankTopics, topicCards } from "../../lib/topicPage";
import TopicStack from "../topic/TopicStack";

/** The most topic cards Home shows; the heading links to the Topics page for the rest. */
const CARDS = 5;

/** The biggest topics as cards, docs/redesign boards 47 and 48. */
export function TopicCards({ posts, topics, series, tagCount }: { posts: PostItem[]; topics: Topic[]; series: SeriesRecord[]; tagCount: number }) {
  const rail = buildTopicRail(posts, topics);
  const cards = topicCards(posts, series, rail.slice(0, CARDS), "posts");
  const ranked = rankTopics(cards, posts, new Date());
  return (
    <section className="k-sec wide">
      <div className="k-sech">
        <span className="t">Topics</span>
        <span className="rule" />
        <Link className="c" href="/topics">
          {plural(rail.length, "topic")} · {plural(tagCount, "tag")}
        </Link>
      </div>
      <TopicStack topics={ranked} />
    </section>
  );
}
