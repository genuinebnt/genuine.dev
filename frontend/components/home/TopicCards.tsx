import Link from "next/link";
import type { PostItem } from "../../lib/api";
import { postPath } from "../../lib/cmsPages";
import { newestFirst, plural, type TopicCount } from "../../lib/home";
import { deriveTopic } from "../../lib/topic";
import { topicStyle, type TopicLooks } from "./topics";

const CARDS = 5;
const POSTS_PER_CARD = 3;

/** One card per topic (the five biggest), each with its newest posts. */
export function TopicCards({
  posts,
  topics,
  looks,
  descriptions,
  tagCount,
}: {
  posts: PostItem[];
  topics: TopicCount[];
  looks: TopicLooks;
  /** Each topic's own description, by key. */
  descriptions: Record<string, string>;
  tagCount: number;
}) {
  const sorted = newestFirst(posts);
  return (
    <section className="k-sec wide">
      <div className="k-sech">
        <span className="t">Topics</span>
        <span className="rule" />
        <Link className="c" href="/topics">
          {plural(topics.length, "topic")} · {plural(tagCount, "tag")}
        </Link>
      </div>
      <div className="hm-topics k-stag">
        {topics.slice(0, CARDS).map((t, i) => {
          const look = looks[t.key];
          const color = look?.color ?? "var(--fg)";
          const top = sorted.filter((p) => deriveTopic(p.metadata) === t.key).slice(0, POSTS_PER_CARD);
          return (
            <div key={t.key} className="tp-card k-lift" style={topicStyle(color, i)}>
              <h4>
                <Link className="k-tp" href={`/topics/${t.key}`} style={topicStyle(color)}>
                  {look?.label ?? t.key}
                </Link>
                <span>{plural(t.count, "post")}</span>
              </h4>
              {descriptions[t.key] && <p className="why">{descriptions[t.key]}</p>}
              <ul>
                {top.map((post) => (
                  <li key={post.slug}>
                    <Link href={postPath(post.slug)}>
                      <span className="t">{post.title}</span>
                      <small>{post.reading_min}m</small>
                      {post.summary && <span className="d">{post.summary}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
