/**
 * Asking for blocks in a message to the assistant (board `docs/redesign/ChatBlocks.html`): `/chart` anywhere in a sentence is a
 * chart, and each one has three small fields that may be left empty. As with `@` (`pointAt.ts`) the words are the record: what the
 * fields say stands in lines under the message, so it is kept, copied, waited with, edited and sent again with it, and the
 * assistant reads the same lines.
 */
import { ASKED_BLOCKS, type AskedBlock } from "./askedBlocks";

export const FIELDS = ["data", "style", "where"] as const;
export type Field = (typeof FIELDS)[number];

/** What was filled in for one block, as `VALUE` writes it. A field that is not there is the assistant's to choose. */
export type Fields = Partial<Record<Field, string>>;

/** A message being written: the owner's words, and the fields of each `/name` in them, in order. */
export type Drafted = { words: string; fields: Fields[] };

/** One `/name` in a message: where it stands, and the part of the sentence it is about. */
export type Asked = { block: AskedBlock; start: number; end: number; about: string };

const byName = new Map(ASKED_BLOCKS.map((block) => [block.name, block]));
const NAME = new RegExp(`(^|[\\s("“])/(${[...byName.keys()].sort((a, b) => b.length - a.length).join("|")})(?![\\w/-])`, "g");

/** The clause a slash stands in: from the block before it, or the start, up to the slash, without the words that only lead to it. */
const clause = (text: string) =>
  text
    .replace(/^[\s,.;:]*(then|and)?\s*/i, "")
    .replace(/^(show|draw|make|give|add|put|insert|write|turn|convert|change)( me)?\s+/i, "")
    .replace(/\s*\b(as|in|with|into|and|then)?\s*\b(a|an|the)?\s*$/i, "")
    .trim();

/** Says nothing by itself: “Show it as a /chart”. */
const POINTS_BACK = /^(it|this|that|these|those|them)?$/i;

/** What the words after a block say it is of (“a /chart of the p99 latency”), up to the next one or the end of the sentence. */
const clauseAfter = (text: string) => {
  const [, said = ""] = /^\s+(?:of|for|about|from|comparing|showing|that shows|which shows)\s+([^\n;]*?)(?:[.!?](?=\s|$)|[\n;]|$)/i.exec(text) ?? [];
  return clause(said.replace(/\s+(in|to|for|after)\s+@[\w/#-]+\s*$/, ""));
};

export function blocksIn(words: string): Asked[] {
  let from = 0;
  const found = [...words.matchAll(NAME)];
  return found.flatMap((match, at) => {
    const block = byName.get(match[2]);
    if (!block) return [];
    const start = match.index + match[1].length;
    const end = match.index + match[0].length;
    const before = clause(words.slice(from, start));
    const next = found[at + 1]?.index ?? words.length;
    const after = POINTS_BACK.test(before) ? clauseAfter(words.slice(end, next)) : "";
    const about = after || before;
    from = after ? next : end;
    return [{ block, start, end, about }];
  });
}

/**
 * The fields after the words became `now`. The same blocks in the same order keep theirs. Otherwise one stretch of the text was replaced
 * by another: the blocks before it and after it keep what was filled in, and those that came with it start empty.
 */
export function followed(was: Drafted, now: string): Fields[] {
  const before = blocksIn(was.words);
  const after = blocksIn(now);
  if (before.length === after.length && before.every(({ block }, at) => block === after[at].block)) return after.map((_, at) => was.fields[at] ?? {});
  const most = Math.min(before.length, after.length);
  let first = 0;
  while (first < most && before[first].block === after[first].block && before[first].start === after[first].start) first++;
  let last = 0;
  const same = (a: Asked, b: Asked) => a.block === b.block && was.words.length - a.end === now.length - b.end;
  while (last < most - first && same(before[before.length - 1 - last], after[after.length - 1 - last])) last++;
  return after.map((_, at) => (at < first ? was.fields[at] : at >= after.length - last ? was.fields[at - after.length + before.length] : undefined) ?? {});
}

/** How the values are written. What the owner typed is quoted; `@…` names a post or a part of one, as it does in the words. */
export const quoted = (text: string) => JSON.stringify(text);
export const fromPicture = (name: string) => `picture ${quoted(name)}`;
export const AT_CURSOR = "at the cursor";

const QUOTED = '"(?:[^"\\\\]|\\\\.)*"';
const REF = "@[\\w/#-]+";
const VALUE: Record<Field, string> = { data: `(?:picture )?${QUOTED}|${REF}`, style: `${QUOTED}|like ${REF}`, where: `${AT_CURSOR}|(?:after|end of) ${REF}` };
const HEADER = "Blocks asked for:";
const LINE = new RegExp(`^(\\d+)\\. /([\\w-]+)${FIELDS.map((field) => `(?:, ${field} (${VALUE[field]}))?`).join("")}$`);

/** The message as it is sent and kept: the words, then a line for each block with something filled in. */
export function recorded({ words, fields }: Drafted): string {
  const lines = blocksIn(words).flatMap(({ block }, at) => {
    const filled = FIELDS.flatMap((field) => (fields[at]?.[field] ? [`${field} ${fields[at][field]}`] : []));
    return filled.length > 0 ? [`${at + 1}. /${block.name}, ${filled.join(", ")}`] : [];
  });
  return lines.length > 0 ? `${words.trimEnd()}\n\n${HEADER}\n${lines.join("\n")}` : words;
}

const plain = (words: string): Drafted => ({ words, fields: blocksIn(words).map(() => ({})) });

/** A kept message taken apart again. Lines that are not exactly what `recorded` writes are the owner's own words. */
export function apart(text: string): Drafted {
  const at = text.lastIndexOf(`\n\n${HEADER}\n`);
  if (at < 0) return plain(text);
  const words = text.slice(0, at);
  const asked = blocksIn(words);
  const fields = asked.map((): Fields => ({}));
  for (const line of text.slice(at + HEADER.length + 3).split("\n")) {
    const match = LINE.exec(line);
    const nth = Number(match?.[1]) - 1;
    if (!match || asked[nth]?.block.name !== match[2]) return plain(text);
    FIELDS.forEach((field, k) => match[3 + k] && (fields[nth][field] = match[3 + k]));
  }
  return { words, fields };
}

/** Several messages as one, in order. */
export function together(messages: readonly Drafted[]): Drafted {
  const said = messages.filter(({ words }) => words.trim());
  return { words: said.map(({ words }) => words).join("\n\n"), fields: said.flatMap(({ words, fields }) => blocksIn(words).map((_, at) => fields[at] ?? {})) };
}

/** What a value names: the owner's own words, a picture that goes along, or something pointed at. */
export type Named = { text: string } | { picture: string } | { ref: string };

export function named(value: string): Named | null {
  const ref = /@([\w/#-]+)$/.exec(value);
  // What was typed may end in an `@…` of its own, and is quoted.
  if (ref && !value.endsWith('"')) return { ref: ref[1] };
  const from = value.indexOf('"');
  if (from < 0) return null;
  const text = String(JSON.parse(value.slice(from)));
  return value.startsWith("picture ") ? { picture: text } : { text };
}

/** Things named only as a place to put a block: the assistant needs to find them, not to read them. */
export function placesOnly({ words, fields }: Drafted): Set<string> {
  const refOf = (value?: string) => (value && (named(value) as { ref?: string } | null)?.ref) || undefined;
  const read = new Set(fields.flatMap(({ data, style }) => [refOf(data), refOf(style)]));
  return new Set(fields.flatMap(({ where }) => refOf(where) ?? []).filter((ref) => !read.has(ref) && !words.includes(`@${ref}`)));
}

/** What a field says on its card, and whether the owner chose it. */
export function fieldSays(field: Field, value: string | undefined, titleOf: (ref: string) => string): { text: string; chosen: boolean } {
  if (!value) return { text: field === "data" ? "your words" : "assistant picks", chosen: false };
  if (value === AT_CURSOR) return { text: value, chosen: true };
  const what = named(value);
  if (!what) return { text: value, chosen: true };
  if ("picture" in what) return { text: "your sketch", chosen: true };
  if ("text" in what) return { text: what.text, chosen: true };
  const title = `“${titleOf(what.ref)}”`;
  return { text: field === "data" ? title.slice(1, -1) : value.replace(/@.*$/, title), chosen: true };
}

/** At most so many bars fit the picture of a card. */
const BARS = 6;

/** The numbers typed under Data, when there are enough of them to draw. */
export function numbersOf(value: string | undefined): number[] | null {
  const what = value ? named(value) : null;
  if (!what || !("text" in what)) return null;
  const numbers = (what.text.match(/(?<![\w.])-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  return numbers.length > 1 ? numbers.slice(0, BARS) : null;
}

/** Rows pasted from a sheet as one line, since a field is one line: cells stay together and rows stay apart. */
export const oneLine = (pasted: string) =>
  pasted
    .trim()
    .replace(/[ \t]*\r?\n\s*/g, "; ")
    .replace(/\t+/g, " ");

/** Gives a picture that no block uses yet to a block with nothing under Data. */
export function withPicture(fields: readonly Fields[], picture: string, at: number): Fields[] {
  const value = fromPicture(picture);
  if (fields.some(({ data }) => data === value) || fields[at]?.data) return [...fields];
  return fields.map((one, k) => (k === at ? { ...one, data: value } : one));
}

/** The fields without a picture that no longer goes along. */
export function withPictures(fields: readonly Fields[], pictures: readonly string[]): Fields[] {
  return fields.map((one) => {
    const what = one.data ? named(one.data) : null;
    return what && "picture" in what && !pictures.includes(what.picture) ? { ...one, data: undefined } : one;
  });
}
