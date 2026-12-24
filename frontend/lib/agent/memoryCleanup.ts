import { ownerFetch } from "../auth/session";
import { plural } from "../plural";
import { AgentRefused } from "./client";
import { addMemory, patchMemory, type MemoryItem } from "./memory";

/** Memories that say the same thing: `keep` is the one to keep (the pinned one, else the newest). */
export type DuplicateGroup = { keep: MemoryItem; redundant: MemoryItem[] };

/** What the server found worth tidying (plan §54). It changes nothing; moving a note to the Trash is the owner's choice. */
export type MemoryReview = { duplicates: DuplicateGroup[]; unused: MemoryItem[] };

/** Days without a recall before a note counts as unused; the server holds the same number. */
export const UNUSED_DAYS = 90;

export async function reviewMemories(signal?: AbortSignal): Promise<MemoryReview> {
  const res = await ownerFetch("/api/admin/agent/memories/review", {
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

export type WordingAnswer = { available: false } | { available: true; wording: string | null };

/** Asks the assistant for one note that says what all of a group's notes say. It changes nothing. */
export async function wordAsOne(group: DuplicateGroup): Promise<WordingAnswer> {
  const res = await ownerFetch("/api/admin/agent/memories/wording", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ notes: [group.keep, ...group.redundant].map((note) => note.id) }),
  });
  if (!res.ok) throw new AgentRefused(res.status, res.status === 409 ? "Those notes have changed. Look at the list again." : "The assistant couldn’t word them. Try again in a moment.");
  return (await res.json()) as WordingAnswer;
}

/** Keeps `body` in place of a group's notes, which go to the Trash as they were. */
export async function keepOneWording(group: DuplicateGroup, body: string): Promise<void> {
  const { scope, scope_ref, always } = group.keep;
  const kept = await addMemory(body, always, { scope, reference: scope_ref ?? undefined });
  for (const note of [group.keep, ...group.redundant]) if (note.id !== kept.id) await patchMemory(note.id, { trashed: true });
}

/** How many notes the clean-up points at, each counted once. */
export function suggestionCount(review: MemoryReview): number {
  const ids = new Set([...redundantNotes(review), ...review.unused].map((note) => note.id));
  return ids.size;
}

/** How many notes one scope holds: everything the assistant was told globally, or about one series or document. */
export type ScopeCount = { scope: "global" | "series" | "document"; reference: string | null; count: number };

export async function memoryScopes(signal?: AbortSignal): Promise<ScopeCount[]> {
  const res = await ownerFetch("/api/admin/agent/memories/scopes", {
    cache: "no-store",
    signal,
  });
  if (!res.ok) throw new AgentRefused(res.status, "The notes couldn’t be counted. Try again in a moment.");
  return (await res.json()) as ScopeCount[];
}

/** Moves a scope's notes (or all of them, with `scope` "all") to the Trash; the server drops their vectors at once. */
export async function forgetMemories(scope: ScopeCount["scope"] | "all", reference: string | null): Promise<number> {
  const res = await ownerFetch("/api/admin/agent/memories/forget", {
    method: "POST",
    headers: { "content-type": "application/json" },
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
  const notes = (n: number) => plural(n, "note");
  const stays = total > count ? ` The other ${notes(total - count)} stay.` : "";
  return `Move ${notes(count)} (${what}) to the Trash for 30 days, then delete them.${stays} They stop being recalled now.`;
}

/** Two notes that ask for opposite things, with the words of each that show it. The owner chooses which stands. */
export type Contradiction = { older: MemoryItem; newer: MemoryItem; older_quote: string; newer_quote: string };

/** An unpinned note that a pinned one already says. */
export type Superseded = { memory: MemoryItem; by: MemoryItem; quote: string };

/** A note the style sheet already says, with the sheet's words that say it. */
export type InStyleSheet = { memory: MemoryItem; quote: string };

/** What the assistant's check of the notes found (plan §54). It changes nothing. */
export type Conflicts = {
  contradictions: Contradiction[];
  superseded: Superseded[];
  in_style_sheet: InStyleSheet[];
  /** Pairs of alike notes compared. */
  weighed: number;
  /** Notes held against the style sheet; 0 when it is empty. */
  against_sheet: number;
  judged: boolean;
};

export type ConflictsAnswer = { available: false } | { available: true; found: Conflicts };

async function post<T>(path: string, failure: string): Promise<T> {
  const res = await ownerFetch(`/api/admin/agent/memories/${path}`, {
    method: "POST",
  });
  if (!res.ok) throw new AgentRefused(res.status, res.status === 429 ? "That was asked a moment ago. Try again in a minute." : failure);
  return (await res.json()) as T;
}

/** Asks the assistant (a model call per pair of alike notes) which notes disagree or are already covered. */
export function checkConflicts(): Promise<ConflictsAnswer> {
  return post("conflicts", "The check didn’t run. Try again in a moment.");
}

export type SuggestAnswer =
  | { available: false }
  | { available: true; failed: true }
  | { available: true; read: number; proposed: MemoryItem[] };

/** Asks the assistant to look through what you said in past chats for lasting preferences; they arrive as Proposed. */
export function suggestMemories(): Promise<SuggestAnswer> {
  return post("suggest", "The assistant couldn’t look through your chats. Try again in a moment.");
}

/** Asks the assistant to read your latest published posts for habits of your writing; they arrive as Proposed. */
export function seedMemories(): Promise<SuggestAnswer> {
  return post("seed", "The assistant couldn’t read your posts. Try again in a moment.");
}

/** How many notes the check points at, each counted once. */
export function conflictCount(found: Conflicts): number {
  const ids = new Set([...found.contradictions.flatMap((c) => [c.older.id, c.newer.id]), ...found.superseded.map((s) => s.memory.id), ...found.in_style_sheet.map((s) => s.memory.id)]);
  return ids.size;
}

/** What to tell the owner after a suggestion or seeding run; `from` says what was read. */
export function suggestSentence(answer: SuggestAnswer, from: "messages" | "posts" = "messages"): string {
  if (!answer.available) return "The assistant is off or has no model to ask. Switch it on in Settings → AI.";
  if ("failed" in answer) return "The model didn’t answer, so nothing was read. Try again in a moment.";
  if (answer.read === 0) return from === "posts" ? "No published post is new since the last time you asked." : "Nothing new since the last time you asked.";
  const n = answer.proposed.length;
  const unit = from === "posts" ? "post" : "message";
  const read = plural(answer.read, unit);
  return n === 0 ? `Read ${read}: nothing worth keeping.` : `Read ${read}: ${plural(n, "note is", "notes are")} waiting under Proposed.`;
}

/** What to tell the owner after a check. */
export function conflictSentence(answer: ConflictsAnswer): string {
  if (!answer.available) return "The assistant is off or has no model to ask. Switch it on in Settings → AI.";
  const { found } = answer;
  const looked = [found.weighed > 0 && `Compared ${plural(found.weighed, "pair")}`, found.against_sheet > 0 && `held ${plural(found.against_sheet, "note")} against your style sheet`].filter(Boolean).join(" and ");
  if (!looked) return "No two notes are alike enough to compare yet.";
  const n = conflictCount(found);
  const said = looked.charAt(0).toUpperCase() + looked.slice(1);
  return n === 0 ? `${said}: all consistent.` : `${said}: ${plural(n, "note")} to look at.`;
}

/** Hands the browser every note as a file (`GET /api/admin/agent/memories/export`); the route needs the sign-in header, so a plain link cannot fetch it. */
export async function downloadMemories(format: "md" | "json"): Promise<void> {
  const res = await ownerFetch(`/api/admin/agent/memories/export?format=${format}`, { cache: "no-store" });
  if (!res.ok) throw new AgentRefused(res.status, "The notes couldn’t be exported. Try again in a moment.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await res.blob());
  link.download = `assistant-memory-${new Date().toISOString().slice(0, 10)}.${format}`;
  link.click();
  URL.revokeObjectURL(link.href);
}
