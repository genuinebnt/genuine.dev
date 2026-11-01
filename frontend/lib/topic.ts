import { API } from "./api";
import { authed } from "./admin/client";

/** The five animated cover motifs a card can draw (`.cov-*` in `_reading-kit.scss`). */
export const TOPIC_COVERS = ["rust", "dist", "sec", "db", "sys"] as const;
export type TopicCover = (typeof TOPIC_COVERS)[number];

/** The topic record (`/api/topics`): how the site names and colours a post's
 *  `metadata.topic`, and which cover its cards draw. */
export type Topic = {
  key: string;
  label: string;
  /** Fixed `#rrggbb`: a topic keeps its colour across themes, it's how a reader
   *  recognises the subject at a glance. */
  color: string;
  description: string;
  cover: TopicCover;
  /** Post slugs the topic page lists under "Start here", in reading order (at most 3). */
  start_here: string[];
};

const TOPIC_KEY = /^[a-z][a-z0-9-]{0,39}$/;
const HEX = /^#[0-9a-fA-F]{6}$/;

/** Every topic, by label. Empty when the API is unreachable: pages still render,
 *  with every topic on its derived hue. */
export async function fetchTopics(): Promise<Topic[]> {
  try {
    const res = await fetch(`${API}/api/topics`, { cache: "no-store" });
    if (!res.ok) return [];
    return (await res.json()) as Topic[];
  } catch {
    return [];
  }
}

/** Replace the whole topic list; topics left out are deleted. */
export async function saveTopics(topics: Topic[]): Promise<void> {
  await authed("/api/admin/topics", { method: "PUT", body: JSON.stringify(topics) });
}

/**
 * The stylesheet the root layout puts in `<head>`: one `--t-<key>` variable per
 * topic, and the accent a `[data-topic]` scope takes. Rendered on the server so
 * every topic colour is right on first paint, in server and client components
 * alike, without a lookup table in the bundle. Keys and colours are re-checked
 * because they're interpolated into CSS.
 */
export function topicsCss(topics: Topic[]): string {
  const valid = topics.filter((t) => TOPIC_KEY.test(t.key) && HEX.test(t.color));
  const vars = valid.map((t) => `--t-${t.key}:${t.color}`).join(";");
  const scopes = valid
    .map(
      (t) =>
        `[data-topic="${t.key}"]{--acc:var(--t-${t.key});` +
        `--acc-bg:color-mix(in srgb,var(--t-${t.key}) 9%,transparent);` +
        `--acc-border:color-mix(in srgb,var(--t-${t.key}) 28%,transparent)}`,
    )
    .join("");
  return `:root{${vars}}${scopes}`;
}

/**
 * Stable hue for a topic with no record, so an author can type a new topic in
 * the editor and it still gets a consistent accent everywhere before it's added
 * in Settings → Topics.
 */
function autoTopicHue(topic: string): number {
  let hash = 0;
  for (let i = 0; i < topic.length; i += 1) {
    hash = (hash * 31 + topic.charCodeAt(i)) >>> 0;
  }
  return hash % 360;
}

/** Derive a topic from metadata, falling back to the first tag. */
export function deriveTopic(metadata?: Record<string, unknown>): string {
  if (!metadata) return "";
  const topic = metadata.topic as string | undefined;
  if (topic) return topic.toLowerCase();
  const tags = metadata.tags as string[] | undefined;
  return (tags?.[0] ?? "").toLowerCase();
}

/** A topic's colour as a CSS value: its record's `--t-<key>` (see `topicsCss`),
 *  else its derived hue. */
export function topicColor(topic?: string): string {
  const key = topic?.toLowerCase() ?? "";
  if (!key) return "var(--acc)";
  const derived = `hsl(${autoTopicHue(key)} 68% 62%)`;
  return TOPIC_KEY.test(key) ? `var(--t-${key}, ${derived})` : derived;
}
