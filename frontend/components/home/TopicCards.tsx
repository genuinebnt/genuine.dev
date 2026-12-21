import Link from "next/link";
import type { PostItem } from "../../lib/api";
import { plural } from "../../lib/home";
import type { SeriesRecord } from "../../lib/series";
import type { Topic } from "../../lib/topic";
import { buildTopicRail, topicCards } from "../../lib/topicPage";
import TopicCardView from "../topic/TopicCardView";

const CARDS = 5;

/** One card per topic (the five biggest), the same card as the Topics page (docs/redesign board 47). */
export function TopicCards({ posts, topics, series, tagCount }: { posts: PostItem[]; topics: Topic[]; series: SeriesRecord[]; tagCount: number }) {
  const rail = buildTopicRail(posts, topics);
  const cards = topicCards(posts, series, rail.slice(0, CARDS), "posts");
  return (
    <section className="k-sec wide">
      <div className="k-sech">
        <span className="t">Topics</span>
        <span className="rule" />
        <Link className="c" href="/topics">
          {plural(rail.length, "topic")} · {plural(tagCount, "tag")}
        </Link>
      </div>
      <div className="tc-flow hm-topics k-stag">
        {cards.map((card, index) => (
          <TopicCardView key={card.key} card={card} variant="home" defaultOpen={index === 0} />
        ))}
      </div>
    </section>
  );
}
