import { formatDay, formatTime } from "../dates";

/** Two asks further apart than this start a new group under their own day separator, even on the same day. */
const QUIET_GAP_MS = 2 * 60 * 60 * 1000;

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** Whether a turn asked at `at` opens a new stretch of the conversation: the first turn, a new day, or after a long quiet. */
export function startsNewStretch(previous: number | undefined, at: number): boolean {
  if (previous === undefined) return true;
  return !sameDay(new Date(previous), new Date(at)) || at - previous >= QUIET_GAP_MS;
}

/** "Today · 10:41", "Yesterday · 18:02" or "21 Dec · 09:15": the label of a day separator (board 30). */
export function separatorLabel(at: number, now: Date): string {
  const moment = new Date(at);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const day = sameDay(moment, now) ? "Today" : sameDay(moment, yesterday) ? "Yesterday" : formatDay(moment, { local: true, year: "auto", now });
  return `${day} · ${formatTime(moment, { local: true })}`;
}

type Said = { role: "me"; text: string; /** The words of an earlier answer it replied to. */ quote?: string } | { role: "bot"; text: string };

const quoted = (text: string, mark: string) => text.trim().split("\n").map((line) => `${mark} ${line}`);

/** A conversation as Markdown the owner can keep: their questions as quotes, what one replied to as a quote inside it, the answers as written. */
export function transcriptMarkdown(title: string, turns: Said[]): string {
  const body = turns
    .filter((turn) => turn.text.trim())
    .map((turn) => (turn.role === "me" ? [...(turn.quote ? [...quoted(turn.quote, "> >"), ">"] : []), ...quoted(turn.text, ">")].join("\n") : turn.text.trim()))
    .join("\n\n");
  return `# ${title}\n\n${body}\n`;
}

/** A file name for an exported conversation: lower case words joined by dashes, never empty. */
export function exportFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "conversation"}.md`;
}

/** An answer's Markdown as one plain line for a list row: no fences, headings, bullets, emphasis or link targets. */
export function plainLine(markdown: string, max = 140): string {
  const line = markdown
    .replace(/```[\s\S]*?```/g, " code ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|[-*+>]|\d+[.)])\s+/gm, "")
    .replace(/[*_~`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return line.length <= max ? line : `${line.slice(0, max - 1).trimEnd()}…`;
}

/** A search hit cut into the parts that match `query` (case ignored) and the parts around it, for marking in a row. */
export function splitHit(text: string, query: string): { text: string; hit: boolean }[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const parts: { text: string; hit: boolean }[] = [];
  let from = 0;
  for (let at = lower.indexOf(needle); at !== -1; at = lower.indexOf(needle, from)) {
    if (at > from) parts.push({ text: text.slice(from, at), hit: false });
    parts.push({ text: text.slice(at, at + needle.length), hit: true });
    from = at + needle.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), hit: false });
  return parts;
}
