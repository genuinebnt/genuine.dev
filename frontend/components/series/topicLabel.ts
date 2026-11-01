import type { Topic } from "../../lib/topic";
import { topicColor } from "../../lib/topic";

/** What the Series page prints for a topic: its label and colour. */
export type TopicLabel = { label: string; color: string };

export function topicLabels(topics: Topic[]): Record<string, TopicLabel> {
  return Object.fromEntries(topics.map((t) => [t.key, { label: t.label, color: t.color || topicColor(t.key) }]));
}

/** A topic with no record still prints: its key as the label, its derived colour. */
export function labelFor(topics: Record<string, TopicLabel>, key: string): TopicLabel {
  return topics[key] ?? { label: key, color: topicColor(key) };
}
