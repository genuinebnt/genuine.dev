import { API } from "./api";
import { authed } from "./admin/client";

/** The five animated cover motifs a card can draw (`.cov-*` in `_reading-kit.scss`). */
export const TOPIC_COVERS = ["rust", "dist", "sec", "db", "sys"] as const;
export type TopicCover = (typeof TOPIC_COVERS)[number];

/** The theme colour slots a topic can take: `--acc`, `--fnc`, `--vio`, `--grn`, `--warn`, `--bad`. */
export const TOPIC_TONES = ["acc", "fnc", "vio", "grn", "warn", "bad"] as const;
export type TopicTone = (typeof TOPIC_TONES)[number];

/** The topic record (`/api/topics`): how the site names and colours a post's
 *  `metadata.topic`, and which cover its cards draw. */
export type Topic = {
  key: string;
  label: string;
  /** The theme slot the topic is drawn in, so it follows every theme as on the boards. */
  tone: TopicTone;
  /** A fixed `#rrggbb` that replaces the slot (kept across themes); null means the slot. */
  color: string | null;
  description: string;
  cover: TopicCover;
  /** Post slugs the topic page lists under "Start here", in reading order (at most 3). */
  start_here: string[];
};

const TOPIC_KEY = /^[a-z][a-z0-9-]{0,39}$/;
const HEX = /^#[0-9a-fA-F]{6}$/;

/** Every topic, by label. Empty when the API is unreachable: pages still render,
 *  with every topic on its derived hue. */
/**
 * A topic's colour as a CSS value: its custom hex, else its theme slot. The accent slot is read as `--acc-base`:
 * a topic page sets `--acc` to this value, so naming `--acc` here would make it refer to itself and drop the page's accent.
 */
export function topicInk(topic: Pick<Topic, "tone" | "color">): string {
  if (topic.color) return topic.color;
  return topic.tone === "acc" ? "var(--acc-base)" : `var(--${topic.tone})`;
}

export async function fetchTopics(): Promise<Topic[]> {
  try {
    const res = await fetch(`${API}/api/topics`, { cache: "no-store" });
    if (!res.ok) return [];
    return (await res.json()) as Topic[];
  } catch {
    return [];
  }
}

/** The description of each tag that has one, by tag: shown above the Articles list when a reader filters by it. */
export async function fetchTagDescriptions(): Promise<Record<string, string>> {
  try {
    const res = await fetch(`${API}/api/tags/descriptions`, { cache: "no-store" });
    if (!res.ok) return {};
    const notes = (await res.json()) as { tag: string; description: string }[];
    return Object.fromEntries(notes.map((note) => [note.tag, note.description]));
  } catch {
    return {};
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
 * because they're interpolated into CSS. `.pvw`, the Appearance preview, has a theme of its own, so it resolves them again.
 */
export function topicsCss(topics: Topic[]): string {
  const valid = topics.filter(
    (t) => TOPIC_KEY.test(t.key) && (TOPIC_TONES as readonly string[]).includes(t.tone) && (t.color === null || HEX.test(t.color)),
  );
  const vars = valid.map((t) => `--t-${t.key}:${topicInk(t)}`).join(";");
  const scopes = valid.map((t) => `[data-topic="${t.key}"]{--acc:var(--t-${t.key})}`).join("");
  return `:root,.pvw{${vars}}${scopes}`;
}

/** Derive a topic from metadata, falling back to the first tag. */
export function deriveTopic(metadata?: Record<string, unknown>): string {
  if (!metadata) return "";
  const topic = metadata.topic as string | undefined;
  if (topic) return topic.toLowerCase();
  const tags = metadata.tags as string[] | undefined;
  return (tags?.[0] ?? "").toLowerCase();
}

/** A topic's colour as a CSS value: its record's `--t-<key>` (see `topicsCss`), else the
 *  neutral `--dim` for a topic nobody has added in Settings yet. */
export function topicColor(topic?: string): string {
  const key = topic?.toLowerCase() ?? "";
  if (!key) return "var(--acc)";
  return TOPIC_KEY.test(key) ? `var(--t-${key}, var(--dim))` : "var(--dim)";
}
