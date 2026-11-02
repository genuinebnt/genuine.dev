/**
 * "What changed" (ReaderPlus board): the author's notes on a published page, and whether
 * this reader has seen them. A page counts as updated for a reader who read some of it
 * before its newest note and hasn't opened it since (`changesSeen.ts` keeps that).
 */

import type { ReadEntry } from "./readHistory";

/** One note, as `/api/docs/{slug}` carries it. */
export type ChangeEntry = { id: string; date: string; note: string; at: string };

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
