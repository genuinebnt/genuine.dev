import { ownerFetch } from "../auth/session";
import { DAY_MS } from "../dates";
import { plural } from "../plural";
import { AgentRefused, refusal } from "./client";
import { searchParams, type ChatSearch } from "./chatFilters";
import type { SentFile } from "./files";
import type { Given } from "./given";
import type { RunView } from "./reducer";
import type { Rating } from "./ratings";
import type { Reply } from "./reply";
import type { StoredWaiting } from "./waiting";

/** A conversation as the history list shows it. */
export type ThreadSummary = {
  id: string;
  title: string;
  pinned: boolean;
  archived: boolean;
  turns: number;
  updated_at: string;
  /** The start of the last answer (or question), one line of plain markdown. */
  preview: string;
  /** The words around the search match, or the start of the answer that has what was asked for; none when only the title matched. */
  hit: string | null;
  /** The answer the hit is from, to open the conversation at. */
  hit_run?: string | null;
  /** That answer is marked wrong. */
  hit_wrong?: boolean;
  /** That answer got a thumbs up. */
  hit_liked?: boolean;
  /** How it stands right now. Only the list says it. */
  state?: ThreadState;
  /** The owner paused it. */
  paused?: boolean;
  /** What it was started over: a post or a series. */
  about_scope?: "document" | "series" | null;
};

/** `idle` when nothing has happened for a day. */
export type ThreadState = "running" | "paused" | "queued" | "needs_you" | "done" | "failed" | "idle";

const STATE_WORDS: Record<ThreadState, { text: string; color: string } | null> = {
  running: { text: "running", color: "var(--vio)" },
  paused: { text: "paused", color: "var(--warn)" },
  queued: { text: "waits its turn", color: "var(--vio)" },
  needs_you: { text: "needs you", color: "var(--warn)" },
  done: { text: "done", color: "var(--grn)" },
  failed: { text: "failed", color: "var(--bad)" },
  // Most of the list is idle; saying so on every row would bury the ones that are not.
  idle: null,
};

/** The word for how a conversation stands, or null when there is nothing to say. */
export const stateWord = (state: ThreadState | undefined) => (state ? STATE_WORDS[state] : null);

/** The word for what a conversation was started over. */
export const aboutWord = (scope: ThreadSummary["about_scope"]) => (scope === "document" ? "post" : scope === "series" ? "series" : null);

/** Which conversations the list shows. */
export type ThreadView = "chats" | "archived" | "deleted";

/** One question and its answer, as the server stored them. */
export type StoredTurn = { run_id: string; prompt: string; answer: string | null; status: "running" | "finished" | "failed" | "stopped"; created_at: string; /** What the owner thought of the answer. */ rating?: Rating | null; /** Its run held words the owner did not write, which the answer may repeat; known once the turn has ended. */ outside_text?: boolean; /** The posts it offered covers for, by slug. */ covers?: string[]; /** Its run changed something, so there are changes to list under the answer. */ changed?: boolean; /** The runs asked at this same point, oldest first, this one among them. */ versions?: string[]; /** The models that answered, in turn, while the owner has the site choose. */ models?: string[]; given?: Given[]; files?: SentFile[]; reply_to?: Reply | null };

export type ThreadDetail = ThreadSummary & {
  /** The turns of the way the conversation now goes. */
  turns_list: StoredTurn[];
  /** Its messages that have not started yet, in the order they go. */
  waiting_list?: StoredWaiting[];
  /** What the owner took out of what the model is given here. */
  left_out: string[];
  context_limit_chars: number;
};

const headers = { "content-type": "application/json" };

async function check(res: Response): Promise<Response> {
  if (res.ok) return res;
  throw new AgentRefused(res.status, res.status === 401 ? "Sign in again to use the assistant." : "The conversations couldn't be loaded. Try again in a moment.");
}

export async function listThreads(search: ChatSearch | null, view: ThreadView, signal?: AbortSignal): Promise<ThreadSummary[]> {
  const params = new URLSearchParams(search ? searchParams(search, new Date()) : {});
  if (view === "archived") params.set("archived", "true");
  if (view === "deleted") params.set("deleted", "true");
  const res = await check(await ownerFetch(`/api/admin/agent/threads?${params}`, { headers, cache: "no-store", signal }));
  return (await res.json()) as ThreadSummary[];
}

export async function getThread(id: string): Promise<ThreadDetail> {
  const res = await check(await ownerFetch(`/api/admin/agent/threads/${id}`, { headers, cache: "no-store" }));
  return (await res.json()) as ThreadDetail;
}

/** Whether the answer of `run` may repeat words the owner did not write. When that cannot be told, it may. */
export async function repeatsOutsideWords(id: string, run: string): Promise<boolean> {
  const turn = await getThread(id).then(
    (thread) => thread.turns_list.find((stored) => stored.run_id === run),
    () => undefined,
  );
  return !(turn?.status === "finished" && turn.outside_text === false);
}

export async function patchThread(id: string, patch: ThreadPatch): Promise<void> {
  await check(await ownerFetch(`/api/admin/agent/threads/${id}`, { method: "PATCH", headers, body: JSON.stringify(patch) }));
}

/** Starts a conversation that goes on from where this one stands, and returns its id. */
export async function copyThread(id: string): Promise<string> {
  const res = await ownerFetch(`/api/admin/agent/threads/${id}/copy`, { method: "POST", headers });
  if (!res.ok) throw await refusal(res);
  return ((await res.json()) as { id: string }).id;
}

/** What a conversation holds, for the dialog that clears it. */
export type ThreadHolds = { messages: number; runs: number; working: boolean; memories: number; proposed: number };

/** The parts of a conversation that can be cleared, each on its own. */
export type ClearParts = { messages: boolean; working: boolean; traces: boolean; memories: boolean };

/** What the dialog ticks at first: the traces keep spend and test cases honest, and what was learned outlives the talk. */
export const CLEAR_FIRST: ClearParts = { messages: true, working: true, traces: false, memories: false };

export async function threadHolds(id: string): Promise<ThreadHolds> {
  const res = await check(await ownerFetch(`/api/admin/agent/threads/${id}/holds`, { headers, cache: "no-store" }));
  return (await res.json()) as ThreadHolds;
}

/** Clears the ticked parts. `patchThread(id, { deleted: false })` puts them all back for 30 days. */
export async function clearThread(id: string, parts: ClearParts): Promise<void> {
  const res = await ownerFetch(`/api/admin/agent/threads/${id}/clear`, { method: "POST", headers, body: JSON.stringify(parts) });
  if (res.ok) return;
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  throw new AgentRefused(res.status, body?.error ?? "Nothing was cleared. Try again in a moment.");
}

/** The line under the dialog's title: "14 messages · 3 runs · 2 memories proposed". */
export function holdsLine(holds: ThreadHolds): string {
  const parts = [plural(holds.messages, "message"), plural(holds.runs, "run")];
  if (holds.proposed) parts.push(`${plural(holds.proposed, "memory", "memories")} proposed`);
  return parts.join(" · ");
}

/** The four ticks, in the order the dialog shows them, with what each one covers. */
export function clearRows(holds: ThreadHolds): { part: keyof ClearParts; title: string; detail: string }[] {
  const learned = holds.memories + holds.proposed;
  return [
    { part: "messages", title: "Messages", detail: `${plural(holds.messages, "message")} · the conversation moves to Deleted` },
    { part: "working", title: "Working memory of this session", detail: holds.working ? "the summary it kept of the older messages" : "it has not kept any yet" },
    { part: "traces", title: "Run traces", detail: `${plural(holds.runs, "run")} · kept by default so test cases stay honest. What they cost always stays in the usage log` },
    { part: "memories", title: "Memories learned here", detail: learned ? `${plural(learned, "memory stays", "memories stay")} unless you tick this` : "none were learned here" },
  ];
}

export type ThreadPatch = { title?: string; pinned?: boolean; archived?: boolean; deleted?: boolean; paused?: boolean; /** Show the way that goes through this run. */ show?: string; left_out?: string[] };

/** The list as it reads once `patch` is applied: a thread that is archived, deleted or restored leaves the tab it is in. */
export function afterPatch(rows: ThreadSummary[], id: string, patch: ThreadPatch): ThreadSummary[] {
  if (patch.archived !== undefined || patch.deleted !== undefined) return rows.filter((row) => row.id !== id);
  const { title, pinned, paused } = patch;
  // What it goes on to be is the server's to say; the list loads again once it has answered.
  const held = paused === undefined ? {} : { paused, state: paused ? ("paused" as const) : undefined };
  return rows.map((row) => (row.id === id ? { ...row, ...(title !== undefined && { title }), ...(pinned !== undefined && { pinned }), ...held } : row));
}

/** Puts a thread back as it was before `afterPatch`, at its old place when it had left the list. */
export function beforePatch(rows: ThreadSummary[], original: ThreadSummary, index: number): ThreadSummary[] {
  if (rows.some((row) => row.id === original.id)) return rows.map((row) => (row.id === original.id ? original : row));
  const restored = [...rows];
  restored.splice(Math.min(index, restored.length), 0, original);
  return restored;
}

export type Group = { label: string; threads: ThreadSummary[] };

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Pinned first, then by the day of the last turn. The server already sorts; this only draws the lines between groups. */
export function groupThreads(threads: ThreadSummary[], now: Date): Group[] {
  const today = startOfDay(now);
  const buckets: Group[] = [
    { label: "Pinned", threads: [] },
    { label: "Today", threads: [] },
    { label: "Yesterday", threads: [] },
    { label: "Last 7 days", threads: [] },
    { label: "Earlier", threads: [] },
  ];
  for (const thread of threads) {
    const at = startOfDay(new Date(thread.updated_at));
    const index = thread.pinned ? 0 : at >= today ? 1 : at >= today - DAY_MS ? 2 : at >= today - 6 * DAY_MS ? 3 : 4;
    buckets[index].threads.push(thread);
  }
  return buckets.filter((group) => group.threads.length > 0);
}

/** What the screen shows for a turn that was stored: its answer as it ended. Its steps are in the run's log, read when the owner asks for them. */
export function viewFromStored(turn: StoredTurn): RunView {
  const status: RunView["status"] = turn.status === "finished" ? "done" : turn.status === "running" ? "stopped" : turn.status === "failed" ? "failed" : "stopped";
  return {
    status,
    runId: turn.run_id,
    text: turn.answer ?? "",
    steps: [],
    stepsUnread: turn.status !== "running",
    pending: [],
    denied: [],
    changedNothing: turn.changed === false,
    covers: turn.covers,
    models: turn.models,
    // A turn the server still lists as running, in a thread being reopened, was cut off with the page.
    problem: turn.status === "failed" ? { id: "answer_unfinished" } : undefined,
    rating: turn.rating ?? undefined,
  };
}
