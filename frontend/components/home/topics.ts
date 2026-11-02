import type { CSSProperties } from "react";
import type { PostItem } from "../../lib/api";
import { deriveTopic, topicColor, topicInk, type Topic } from "../../lib/topic";

/** What the Home page needs to draw a topic: its name, colour and cover motif. */
export type TopicLook = Pick<Topic, "key" | "label" | "cover"> & { color: string };

export type TopicLooks = Record<string, TopicLook>;

export function topicLooks(topics: Topic[]): TopicLooks {
  return Object.fromEntries(topics.map((t) => [t.key, { key: t.key, label: t.label, color: topicInk(t), cover: t.cover }]));
}

/** The look for a post's topic; a topic with no record still gets its derived colour. */
export function lookOf(post: PostItem, looks: TopicLooks): TopicLook {
  const key = deriveTopic(post.metadata);
  return looks[key] ?? { key, label: key || "Post", color: topicColor(key), cover: "sys" };
}

/** `--c` (and the stagger index `--i`) for an element drawn in a topic's colour. */
export function topicStyle(color: string, index?: number): CSSProperties {
  return { "--c": color, ...(index === undefined ? {} : { "--i": index }) } as CSSProperties;
}
