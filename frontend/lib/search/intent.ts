/**
 * Reads what was typed in the palette for more than words to match: a prefix
 * (`>` for commands, `#` for a tag) or a plain phrase such as "posts about rust
 * this month". It only acts on what it can name, and says what it understood so
 * the reader sees the reading before trusting it; anything else is left to search.
 */

export type Intent = {
  /** The words left to search for once the recognised parts are taken out. */
  text: string;
  commandsOnly: boolean;
  kind: "post" | "wiki" | "page" | null;
  tag: string | null;
  /** Only documents dated on or after this day (`YYYY-MM-DD`). */
  since: string | null;
  /** What was recognised, in the reader's words, for the chip under the box. */
  reading: string[];
};

const KINDS: [RegExp, "post" | "wiki" | "page", string][] = [
  [/^(posts?|articles?|essays?|writing)$/, "post", "posts"],
  [/^(wiki|notes|docs)$/, "wiki", "wiki pages"],
  [/^pages?$/, "page", "pages"],
];

/** Words that carry no topic when they lead or join a phrase. */
const FILLER = new Set(["about", "on", "of", "the", "a", "an", "all", "any", "show", "me", "find", "list", "from", "in", "my", "written", "published", "updated", "since", "during"]);

const DAY_MS = 24 * 60 * 60 * 1000;

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function daysBack(now: Date, days: number): string {
  return isoDay(new Date(now.getTime() - days * DAY_MS));
}

/** A time phrase at `words[i]`: the cut-off day, how it reads, and how many words it used. */
function timeAt(words: string[], i: number, now: Date): { since: string; reading: string; used: number } | null {
  const two = `${words[i]} ${words[i + 1] ?? ""}`;
  if (words[i] === "today") return { since: isoDay(now), reading: "today", used: 1 };
  if (words[i] === "yesterday") return { since: daysBack(now, 1), reading: "since yesterday", used: 1 };
  if (/^(this|past|last) week$/.test(two)) return { since: daysBack(now, 7), reading: "the last 7 days", used: 2 };
  if (/^(this|past|last) month$/.test(two)) return { since: daysBack(now, 30), reading: "the last 30 days", used: 2 };
  if (/^(this|past|last) year$/.test(two)) return { since: daysBack(now, 365), reading: "the last year", used: 2 };
  const lastN = /^(?:last|past)$/.test(words[i]) && /^\d+$/.test(words[i + 1] ?? "") && /^days?$/.test(words[i + 2] ?? "");
  if (lastN) return { since: daysBack(now, Number(words[i + 1])), reading: `the last ${words[i + 1]} days`, used: 3 };
  return null;
}

export function parseIntent(raw: string, now: Date = new Date()): Intent {
  const base: Intent = { text: raw.trim(), commandsOnly: false, kind: null, tag: null, since: null, reading: [] };
  const trimmed = raw.trimStart();

  if (trimmed.startsWith(">")) return { ...base, text: trimmed.slice(1).trim(), commandsOnly: true };
  if (trimmed.startsWith("#")) {
    const tag = trimmed.slice(1).trim().toLowerCase();
    return { ...base, text: "", tag: tag || null, reading: tag ? [`tagged #${tag}`] : [] };
  }

  const words = raw.toLowerCase().replace(/[?!,.]/g, " ").split(/\s+/).filter(Boolean);
  if (words.length < 2) return base;

  const taken = new Set<number>();
  const found = { ...base };
  for (let i = 0; i < words.length; i++) {
    const time = found.since === null ? timeAt(words, i, now) : null;
    if (time) {
      found.since = time.since;
      found.reading.push(time.reading);
      for (let k = 0; k < time.used; k++) taken.add(i + k);
      continue;
    }
    const kind = found.kind === null ? KINDS.find(([pattern]) => pattern.test(words[i])) : undefined;
    if (kind) {
      found.kind = kind[1];
      found.reading.unshift(kind[2]);
      taken.add(i);
    }
  }
  if (found.reading.length === 0) return base;

  const rest = words.filter((word, i) => !taken.has(i) && !FILLER.has(word));
  return { ...found, text: rest.join(" ") };
}
