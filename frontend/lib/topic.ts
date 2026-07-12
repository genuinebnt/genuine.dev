// Fixed hex for every curated topic — not theme vars. A topic's color is its own
// identity (it's how a reader recognises "this is a security post" at a glance across
// every list/badge), so it stays constant across themes rather than shifting with the
// active palette. Keep this list identical to globals.scss's $topics map and the
// .t-* topic-bar classes — three copies of the same seven colors, kept in sync by hand.
export const TOPIC_COLORS: Record<string, string> = {
  infosec: "#00c896",
  rust: "#f0703c",
  distributed: "#4a90e8",
  systems: "#9270e0",
  performance: "#d957d4",
  ctf: "#ef5350",
  compilers: "#e0a92e",
};

/** Curated topics that ship with hand-picked accents; suggested first in the UI. */
export const TOPIC_KEYS = Object.keys(TOPIC_COLORS) as (keyof typeof TOPIC_COLORS)[];

/**
 * Stable hue for a topic with no curated color, so an author can invent a topic
 * in the editor and it still gets a consistent accent everywhere (list bars,
 * pills, filter cards) without touching this file.
 */
function autoTopicHue(topic: string): number {
  let hash = 0;
  for (let i = 0; i < topic.length; i += 1) {
    hash = (hash * 31 + topic.charCodeAt(i)) >>> 0;
  }
  return hash % 360;
}

export const TOPIC_CSS_CLASSES: Record<string, string> = {
  rust: "t-rust",
  infosec: "t-infosec",
  distributed: "t-distributed",
  systems: "t-systems",
  performance: "t-performance",
  ctf: "t-ctf",
  compilers: "t-compilers",
};

/** Derive a topic from metadata, falling back to the first tag. */
export function deriveTopic(metadata?: Record<string, unknown>): string {
  if (!metadata) return "";
  const topic = metadata.topic as string | undefined;
  if (topic) return topic.toLowerCase();
  const tags = metadata.tags as string[] | undefined;
  return (tags?.[0] ?? "").toLowerCase();
}

/**
 * `overrides` lets a caller supply owner-set topic colors explicitly (SSR, where
 * `window` isn't available); a client component can omit it and this reads
 * `window.__topicColors` itself, populated by the boot script.
 */
export function topicColor(topic?: string, overrides?: Record<string, string>): string {
  const key = topic?.toLowerCase() ?? "";
  if (!key) return "var(--acc)";
  const custom = overrides ?? (typeof window !== "undefined" ? window.__topicColors : undefined);
  return custom?.[key] ?? TOPIC_COLORS[key] ?? `hsl(${autoTopicHue(key)} 68% 62%)`;
}

export function topicCssClass(topic?: string): string {
  return TOPIC_CSS_CLASSES[topic?.toLowerCase() ?? ""] ?? "";
}
