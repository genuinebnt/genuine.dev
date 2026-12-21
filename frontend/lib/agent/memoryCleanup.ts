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

/** How many notes one scope holds: everything the assistant was told globally, or about one series or document. */
export type ScopeCount = { scope: "global" | "series" | "document"; reference: string | null; count: number };

export async function memoryScopes(signal?: AbortSignal): Promise<ScopeCount[]> {
  const res = await fetch(`${API}/api/admin/agent/memories/scopes`, {
    headers: { authorization: `Bearer ${getToken() ?? ""}` },
    cache: "no-store",
    signal,
  });
  if (!res.ok) throw new AgentRefused(res.status, "The notes couldn’t be counted. Try again in a moment.");
  return (await res.json()) as ScopeCount[];
}

/** Moves a scope's notes (or all of them, with `scope` "all") to the Trash; the server drops their vectors at once. */
export async function forgetMemories(scope: ScopeCount["scope"] | "all", reference: string | null): Promise<number> {
  const res = await fetch(`${API}/api/admin/agent/memories/forget`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${getToken() ?? ""}` },
    body: JSON.stringify({ scope, reference }),
  });
  if (!res.ok) throw new AgentRefused(res.status, "That didn’t clear. Try again in a moment.");
  return ((await res.json()) as { forgotten: number }).forgotten;
}

/** The button for one scope, with its count. */
export function forgetLabel(item: ScopeCount): string {
  const where = item.scope === "global" ? "Everyday notes" : item.scope === "series" ? `Series “${item.reference}”` : `Post “${item.reference}”`;
  return `${where} · ${item.count}`;
}

/** What the confirmation says goes, and what stays, before anything is cleared. */
export function forgetSentence(count: number, total: number, what: string): string {
  const notes = (n: number) => `${n} ${n === 1 ? "note" : "notes"}`;
  const stays = total > count ? ` The other ${notes(total - count)} stay.` : "";
  return `Move ${notes(count)} (${what}) to the Trash for 30 days, then delete them.${stays} They stop being recalled now.`;
}
