/**
 * Quick capture (board A7, X7): one field, text and links only, filed into the ideas lane. Filing is deterministic: the first
 * line becomes the title, a bare link becomes "Link: host/path", and tags and a topic are only suggested from words the author
 * already uses. Nothing is sent to a model, and nothing is created without a press.
 */
export type Captured = { title: string; note: string; link: string | null };

const TITLE_CHARS = 80;
const BARE_LINK = /^https?:\/\/\S+$/i;

const clip = (text: string) => (text.length > TITLE_CHARS ? `${text.slice(0, TITLE_CHARS - 1).trimEnd()}…` : text);

/** The idea a captured text becomes, or null when it is empty. */
export function parseCapture(text: string): Captured | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (BARE_LINK.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const path = url.pathname === "/" ? "" : url.pathname.replace(/\/$/, "");
      return { title: clip(`Link: ${url.hostname.replace(/^www\./, "")}${path}`), note: trimmed, link: trimmed };
    } catch {
      return { title: clip(trimmed), note: "", link: null };
    }
  }
  const [first, ...rest] = trimmed.split("\n");
  const link = trimmed.match(/https?:\/\/\S+/)?.[0] ?? null;
  const title = clip(first.trim());
  const note = (first.length > TITLE_CHARS ? trimmed : rest.join("\n").trim()).trim();
  return { title, note, link };
}

const words = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}+-]+/gu) ?? []);

/** Up to three of the author's own tags that the text names, most used first. */
export function suggestTags(text: string, known: { tag: string; count: number }[]): string[] {
  const present = words(text);
  return known
    .filter((entry) => present.has(entry.tag.toLowerCase()))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((entry) => entry.tag);
}

/** The topic whose key or label the text names, when exactly one is. */
export function suggestTopic(text: string, topics: { key: string; label: string }[]): string | null {
  const present = words(text);
  const named = topics.filter((topic) => present.has(topic.key.toLowerCase()) || present.has(topic.label.toLowerCase()));
  return named.length === 1 ? named[0].key : null;
}

/** What goes in the idea's note: what was captured, then the tags that were suggested and kept. */
export function noteWithTags(captured: Captured, tags: string[]): string {
  return [captured.note, tags.length ? `Tags: ${tags.join(", ")}` : ""].filter(Boolean).join("\n\n");
}
