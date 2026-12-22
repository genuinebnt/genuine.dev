import Link from "next/link";
import type { PostItem } from "../../lib/api";
import { plural } from "../../lib/home";
import type { SeriesRecord } from "../../lib/series";
import type { Topic } from "../../lib/topic";
import { buildTopicRail, rankTopics, topicCards } from "../../lib/topicPage";
import TopicStack from "../topic/TopicStack";

/** The most topics Home shows; the heading links to the Topics page for the rest. */
const SHOWN = 5;

/** The biggest topics as the Topics page's numbered stack, docs/redesign board 51. */
export function HomeTopics({ posts, topics, series, tagCount }: { posts: PostItem[]; topics: Topic[]; series: SeriesRecord[]; tagCount: number }) {
  const rail = buildTopicRail(posts, topics);
  const ranked = rankTopics(topicCards(posts, series, rail.slice(0, SHOWN), "posts"), posts, new Date());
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
