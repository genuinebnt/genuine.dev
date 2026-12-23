/**
 * "What changed" (ReaderPlus board): the author's notes on a published page, and whether
 * this reader has seen them. A page counts as updated for a reader who read some of it
 * before its newest note and hasn't opened it since (`changesSeen.ts` keeps that).
 */

import { API } from "./apiBase";
import type { ReadEntry } from "./readHistory";
import { formatDay } from "./dates";
import { plural } from "./plural";

/** One note, as `/api/docs/{slug}` carries it. */
export type ChangeEntry = { id: string; date: string; note: string; at: string; has_diff: boolean };

export type DiffSegment = { edit: "equal" | "removed" | "added"; text: string };
export type DiffHunk = { kind: "changed" | "added" | "removed"; new_index: number | null; segments: DiffSegment[] };
/** One note's diff, as `/api/changes/{id}/diff` carries it: only the paragraphs that differ. */
export type ChangeDiff = { hunks: DiffHunk[]; unchanged_paragraphs: number; truncated: boolean };

/** A note's diff; `"none"` when the versions it compared were not kept, `"failed"` when the API couldn't be reached. */
export async function fetchChangeDiff(id: string): Promise<ChangeDiff | "none" | "failed"> {
  try {
    const res = await fetch(`${API}/api/changes/${encodeURIComponent(id)}/diff`, { cache: "no-store" });
    if (res.status === 404) return "none";
    return res.ok ? ((await res.json()) as ChangeDiff) : "failed";
  } catch {
    return "failed";
  }
}

/**
 * Whether an edited paragraph is one this reader highlighted: a changed or removed hunk
 * whose old wording contains a quote they marked. Added paragraphs can't have been read.
 */
export function editsHighlight(hunk: DiffHunk, quotes: string[]): boolean {
  if (hunk.kind === "added") return false;
  const before = hunk.segments
    .filter((segment) => segment.edit !== "added")
    .map((segment) => segment.text)
    .join("");
  return quotes.some((quote) => quote.trim() !== "" && before.includes(quote));
}

/** "2 paragraphs changed · 12 unchanged", the diff's header line. */
export function diffSummary(diff: ChangeDiff): string {
  const count = diff.hunks.length;
  const changed = `${plural(count, "paragraph")} changed`;
  return diff.unchanged_paragraphs > 0 ? `${changed} · ${diff.unchanged_paragraphs} unchanged` : changed;
}

export type DiffPiece = DiffSegment & { code: boolean };

/**
 * A hunk's segments with its Markdown code marked as code instead of shown in backticks. A segment can start or end inside a
 * code span, and the old and the new wording each have their own, so both sides are followed. A paragraph whose marks do not
 * pair up on both sides, or that is a fenced block, keeps them as typed.
 */
export function diffPieces({ segments }: DiffHunk): DiffPiece[] {
  const side = (left: DiffSegment["edit"]) => segments.filter(({ edit }) => edit !== left).map(({ text }) => text).join("");
  const paired = (text: string) => !text.includes("``") && text.split("`").length % 2 === 1;
  if (!paired(side("added")) || !paired(side("removed"))) return segments.map((segment) => ({ ...segment, code: false }));
  let [inOld, inNew] = [false, false];
  return segments.flatMap(({ edit, text }) =>
    text.split("`").flatMap((part, i) => {
      if (i > 0 && edit !== "added") inOld = !inOld;
      if (i > 0 && edit !== "removed") inNew = !inNew;
      return part ? [{ edit, text: part, code: edit === "removed" ? inOld : inNew }] : [];
    }),
  );
}

export type NotePiece = { kind: "text" | "code" | "del" | "ins"; text: string };

const MARKS: { open: string; kind: NotePiece["kind"] }[] = [
  { open: "`", kind: "code" },
  { open: "~~", kind: "del" },
  { open: "++", kind: "ins" },
];

/**
 * A note's inline marks: `code`, ~~removed~~ and ++added++ (the board's "Relaxed →
 * Release"). Marks don't nest, and one that is never closed, or closes on nothing, is
 * kept as the author typed it.
 */
export function parseChangeNote(note: string): NotePiece[] {
  const pieces: NotePiece[] = [];
  const pushText = (text: string) => {
    const last = pieces[pieces.length - 1];
    if (last?.kind === "text") last.text += text;
    else if (text) pieces.push({ kind: "text", text });
  };
  let at = 0;
  while (at < note.length) {
    const mark = MARKS.find(({ open }) => note.startsWith(open, at));
    const close = mark ? note.indexOf(mark.open, at + mark.open.length) : -1;
    if (mark && close > at + mark.open.length) {
      pieces.push({ kind: mark.kind, text: note.slice(at + mark.open.length, close) });
      at = close + mark.open.length;
    } else {
      pushText(note[at]);
      at += 1;
    }
  }
  return pieces;
}

/**
 * Whether a page changed since this reader last had it open: they read some of it, and
 * its newest note is later than both their last progress and their last look at the notes.
 */
export function changedSinceRead(changedAt: string | null | undefined, read: ReadEntry | undefined, seenAt: number | undefined): boolean {
  if (!changedAt || !read || read.percent <= 0) return false;
  return Date.parse(changedAt) > Math.max(read.updatedAt, seenAt ?? 0);
}

/** "31 Oct", as the board dates changes; `day` is `YYYY-MM-DD`. Plain, so server components can call it too. */
export function changeDay(day: string): string {
  return formatDay(day);
}
