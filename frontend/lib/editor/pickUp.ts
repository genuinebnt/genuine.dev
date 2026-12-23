/**
 * "Pick up where I left off" (docs/AGENT-PLAN.md §68.2 N9, board A4): what a draft looks like to someone who left it days ago,
 * built with a fixed template from the draft, its revisions and the proposals waiting for it. No model and no cost, so it
 * works with the assistant off.
 */
import type { Waiting } from "../agent/inbox";
import { DAY_MS } from "../dates";

/** A block of the draft: its section (counted from 1 over `##` and `###` headings, 0 before the first) and its place in it. */
export type Place = { section: number; heading: string | null; /** 0 for the heading itself. */ paragraph: number };

export type PickUp = {
  /** "3 days ago". */
  ago: string;
  /** Where the last saved edit was, or `null` when there is no earlier version to compare with. */
  where: Place | null;
  /** The first few notes to self, as written after `TODO`. */
  notes: string[];
  noteCount: number;
  /** What the post's kind still needs, in the recipe's words. */
  missing: string[];
  waiting: WaitingSummary;
};

/** The proposals waiting for this post: how many, in what words, and how many of them are answered in the inbox. */
export type WaitingSummary = { count: number; words: string; inInbox: number };

export const daysAway = (updatedAt: string, now: number): number => Math.floor((now - Date.parse(updatedAt)) / DAY_MS);

const agoWords = (days: number): string => (days === 1 ? "yesterday" : `${days} days ago`);

/** What a line's `TODO` says, or `null` for a line that is not a note to self. */
export function noteToSelf(line: string): string | null {
  const note = /^\s*(?:[-*]\s+)?TODO\b(?:: you)?:?\s*(.*)$/i.exec(line);
  return note && (note[1].trim() || "TODO");
}

/** Notes to self: lines that start with `TODO`, outside code fences. */
export function notesToSelf(markdown: string): string[] {
  const found: string[] = [];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const note = fenced ? null : noteToSelf(line);
    if (note !== null) found.push(note);
  }
  return found;
}

/** A heading as it reads, without the marks of its formatting. */
const plain = (heading: string): string => heading.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*_]/g, "").trim();

/** The draft as blocks (headings, paragraphs, whole code fences), each with its place. */
function blocksOf(markdown: string): { text: string; place: Place }[] {
  const blocks: { text: string; place: Place }[] = [];
  let section = 0;
  let heading: string | null = null;
  let paragraph = 0;
  let open: string[] = [];
  let fenced = false;
  const close = () => {
    if (open.length === 0) return;
    paragraph += 1;
    blocks.push({ text: open.join("\n"), place: { section, heading, paragraph } });
    open = [];
  };
  for (const line of markdown.split("\n")) {
    const isFence = /^\s*```/.test(line);
    const title = fenced || isFence ? null : /^#{2,3}\s+(.+?)\s*#*\s*$/.exec(line);
    if (title) {
      close();
      section += 1;
      heading = plain(title[1]);
      paragraph = 0;
      blocks.push({ text: line.trim(), place: { section, heading, paragraph } });
      continue;
    }
    if (isFence) fenced = !fenced;
    if (!fenced && line.trim() === "") close();
    else open.push(line);
  }
  close();
  return blocks;
}

/** The last block that changed between two versions, or the one before the gap when text was only taken out. */
export function lastEdited(before: string, after: string): Place | null {
  const old = blocksOf(before);
  const now = blocksOf(after);
  if (now.length === 0) return null;
  let head = 0;
  while (head < old.length && head < now.length && old[head].text === now[head].text) head += 1;
  if (head === old.length && head === now.length) return null;
  let tail = 0;
  while (tail < old.length - head && tail < now.length - head && old[old.length - 1 - tail].text === now[now.length - 1 - tail].text) tail += 1;
  return now[Math.max(0, now.length - tail - 1)].place;
}

const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

/** "§3 Cause, second paragraph"; "the introduction" before the first heading. */
export function placeWords(place: Place): string {
  const paragraph = place.paragraph === 0 ? "" : `, ${ORDINALS[place.paragraph - 1] ? `${ORDINALS[place.paragraph - 1]} paragraph` : `paragraph ${place.paragraph}`}`;
  return `${place.section === 0 ? "the introduction" : `§${place.section} ${place.heading}`}${paragraph}`;
}

const REWRITES = ["docs.append_text", "docs.replace_text", "docs.propose_replace_text", "docs.wrap_in_directive", "docs.set_directive_args", "docs.move_block", "docs.split_section"];

/** What the inbox holds for `slug`, and the `staged` edits the editor is already showing as cards, summed up as "2 rewrites, 1 alt text". */
export function waitingFor(slug: string, inbox: Pick<Waiting, "tool" | "args">[], staged: number): WaitingSummary {
  const mine = inbox.filter((item) => (item.tool.startsWith("docs.") || item.tool.startsWith("reviews.")) && item.args.slug === slug);
  const counts = { rewrite: staged, "alt text": 0, "other change": 0 };
  for (const item of mine) {
    if (REWRITES.includes(item.tool)) counts.rewrite += 1;
    else if (item.tool === "docs.set_metadata" && Array.isArray(item.args.alt_text) && item.args.alt_text.length > 0) counts["alt text"] += 1;
    else counts["other change"] += 1;
  }
  const words = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([kind, count]) => `${count} ${kind}${count > 1 && kind !== "alt text" ? "s" : ""}`)
    .join(", ");
  return { count: mine.length + staged, words, inInbox: mine.length };
}

/** `null` when the draft was touched within a day, or is empty: there is nothing to welcome anyone back to. */
export function pickUp(input: { updatedAt: string; now: number; markdown: string; where: Place | null; missing: string[]; waiting: WaitingSummary }): PickUp | null {
  const days = daysAway(input.updatedAt, input.now);
  if (!Number.isFinite(days) || days < 1 || input.markdown.trim() === "") return null;
  const notes = notesToSelf(input.markdown);
  return { ago: agoWords(days), where: input.where, notes: notes.slice(0, 2), noteCount: notes.length, missing: input.missing, waiting: input.waiting };
}
