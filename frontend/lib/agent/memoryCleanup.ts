import { API } from "../api";
import { getToken } from "../auth/session";
import { AgentRefused } from "./client";
import type { MemoryItem } from "./memory";

/** Memories that say the same thing: `keep` is the one to keep (the pinned one, else the newest). */
export type DuplicateGroup = { keep: MemoryItem; redundant: MemoryItem[] };

/** What the server found worth tidying (plan §54). It changes nothing; moving a note to the Trash is the owner's choice. */
export type MemoryReview = { duplicates: DuplicateGroup[]; unused: MemoryItem[] };

/** Days without a recall before a note counts as unused; the server holds the same number. */
export const UNUSED_DAYS = 90;

export async function reviewMemories(signal?: AbortSignal): Promise<MemoryReview> {
  const res = await fetch(`${API}/api/admin/agent/memories/review`, {
    headers: { authorization: `Bearer ${getToken() ?? ""}` },
    cache: "no-store",
    signal,
  });
  if (!res.ok) throw new AgentRefused(res.status, "The suggestions couldn’t be loaded. Try again in a moment.");
  return (await res.json()) as MemoryReview;
}

/** The notes a "Merge" would move to the Trash: every duplicate except the one kept. */
export function redundantNotes(review: MemoryReview): MemoryItem[] {
  return review.duplicates.flatMap((group) => group.redundant);
}

/** How many notes the clean-up points at, each counted once. */
export function suggestionCount(review: MemoryReview): number {
  const ids = new Set([...redundantNotes(review), ...review.unused].map((note) => note.id));
  return ids.size;
}
