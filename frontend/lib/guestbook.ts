import { API } from "./api";
import { DAY_MS } from "./dates";
import { askApi } from "./speed/answers";

/** One approved note on the guestbook page (`GET /api/guestbook`). The email is never served. */
/** The longest note or reply, as the server holds it. */
export const MAX_REPLY = 600;

/** The owner's public answer under a note. */
export type GuestbookReply = { body: string; date: string };

export type GuestbookNote = { id: string; name: string; body: string; date: string; reply: GuestbookReply | null };

/** A note as the owner sees it in the queue: with the optional email, and whether it is shown yet. */
export type OwnerGuestbookNote = GuestbookNote & { email: string | null; approved: boolean };

/** Approved notes, newest first; empty when the API is unreachable, like the other listings. */
export async function fetchGuestbook(): Promise<GuestbookNote[]> {
  try {
    const res = await askApi("/api/guestbook");
    if (!res.ok) return [];
    return (await res.json()) as GuestbookNote[];
  } catch {
    return [];
  }
}

export type LeaveNoteResult = { kind: "sent" } | { kind: "invalid"; reason: string } | { kind: "rate_limited" } | { kind: "failed" };

/** Leaves a note, which waits for the owner. `website` is the hidden honeypot field. */
export async function leaveGuestbookNote(note: { name: string; email: string; body: string; website: string }): Promise<LeaveNoteResult> {
  try {
    const res = await fetch(`${API}/api/guestbook`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(note),
    });
    if (res.ok) return { kind: "sent" };
    if (res.status === 429) return { kind: "rate_limited" };
    if (res.status === 400 || res.status === 422) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return { kind: "invalid", reason: body.error ?? "Check the form and try again." };
    }
    return { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

/** The words under the form for a result other than `sent`. */
export function leaveNoteProblem(result: LeaveNoteResult): string | null {
  switch (result.kind) {
    case "invalid":
      return result.reason;
    case "rate_limited":
      return "That's a few notes in a short while. Try again in a few minutes.";
    case "failed":
      return "Couldn't send the note. Try again in a moment.";
    case "sent":
      return null;
  }
}

/** A note this browser sent that the owner has not published yet; kept here only, to show its writer. */
export type PendingNote = { name: string; body: string; sent: string };

const PENDING_KEY = "guestbook-pending";
/** A note still unpublished after this long was not taken; it stops showing. */
const PENDING_DAYS = 30;

export function readPending(): PendingNote[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((note): note is PendingNote => typeof note?.name === "string" && typeof note?.body === "string" && typeof note?.sent === "string");
  } catch {
    return [];
  }
}

export function writePending(notes: PendingNote[]): void {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(notes));
  } catch {
    // A full or blocked store only means the reader is not reminded of their note.
  }
}

/** The pending notes that are neither on the wall by now nor too old to still be waiting. */
export function stillWaiting(pending: PendingNote[], published: Pick<GuestbookNote, "name" | "body">[], now: Date): PendingNote[] {
  const oldest = now.getTime() - PENDING_DAYS * DAY_MS;
  return pending.filter(
    (note) => Date.parse(note.sent) >= oldest && !published.some((shown) => shown.name.trim() === note.name.trim() && shown.body.trim() === note.body.trim()),
  );
}

export type NoteMonth<T> = { key: string; year: number; month: number; notes: T[] };

/** Notes under the month of their `YYYY-MM-DD` date, keeping their order; `current` adds an empty month for today's pending note. */
export function notesByMonth<T extends { date: string }>(notes: T[], current?: string): NoteMonth<T>[] {
  const months: NoteMonth<T>[] = [];
  const open = (date: string) => {
    const key = date.slice(0, 7);
    let entry = months.find((month) => month.key === key);
    if (!entry) {
      entry = { key, year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)), notes: [] };
      months.push(entry);
    }
    return entry;
  };
  if (current) open(current);
  for (const note of notes) open(note.date).notes.push(note);
  return months;
}
