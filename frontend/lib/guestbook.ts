import { API } from "./api";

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
    const res = await fetch(`${API}/api/guestbook`, { cache: "no-store" });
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
