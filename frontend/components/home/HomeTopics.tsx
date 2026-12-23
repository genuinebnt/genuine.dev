import Link from "next/link";
import type { RankedTopic } from "../../lib/topicPage";
import TopicStack from "../topic/TopicStack";
import { plural } from "../../lib/plural";

/** The biggest topics as the Topics page's numbered stack, docs/redesign board 51. */
export function HomeTopics({ topics, topicCount, tagCount }: { topics: RankedTopic[]; topicCount: number; tagCount: number }) {
  return (
    <section className="k-sec wide">
      <div className="k-sech">
        <span className="t">Topics</span>
        <span className="rule" />
        <Link className="c" href="/topics">
          {plural(topicCount, "topic")} · {plural(tagCount, "tag")}
        </Link>
      </div>
      <TopicStack topics={topics} />
    </section>
  );
}
