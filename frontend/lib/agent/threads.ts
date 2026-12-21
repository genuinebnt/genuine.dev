import { API } from "../api";
import { getToken } from "../auth/session";
import { AgentRefused } from "./client";
import type { RunView } from "./reducer";

/** A conversation as the history list shows it. */
export type ThreadSummary = { id: string; title: string; pinned: boolean; archived: boolean; turns: number; updated_at: string };

/** One question and its answer, as the server stored them. */
export type StoredTurn = { run_id: string; prompt: string; answer: string | null; status: "running" | "finished" | "failed" | "stopped"; created_at: string };

export type ThreadDetail = ThreadSummary & { turns_list: StoredTurn[] };

const headers = () => ({ "content-type": "application/json", authorization: `Bearer ${getToken() ?? ""}` });

async function check(res: Response): Promise<Response> {
  if (res.ok) return res;
  throw new AgentRefused(res.status, res.status === 401 ? "Sign in again to use the assistant." : "The conversations couldn't be loaded. Try again in a moment.");
}

export async function listThreads(query: string, archived: boolean, signal?: AbortSignal): Promise<ThreadSummary[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (archived) params.set("archived", "true");
  const res = await check(await fetch(`${API}/api/admin/agent/threads?${params}`, { headers: headers(), cache: "no-store", signal }));
  return (await res.json()) as ThreadSummary[];
}

export async function getThread(id: string): Promise<ThreadDetail> {
  const res = await check(await fetch(`${API}/api/admin/agent/threads/${id}`, { headers: headers(), cache: "no-store" }));
  return (await res.json()) as ThreadDetail;
}

export async function patchThread(id: string, patch: { title?: string; pinned?: boolean; archived?: boolean }): Promise<void> {
  await check(await fetch(`${API}/api/admin/agent/threads/${id}`, { method: "PATCH", headers: headers(), body: JSON.stringify(patch) }));
}

export type ThreadPatch = { title?: string; pinned?: boolean; archived?: boolean };

/** The list as it reads once `patch` is applied: a thread that is archived or restored leaves the tab it is in. */
export function afterPatch(rows: ThreadSummary[], id: string, patch: ThreadPatch): ThreadSummary[] {
  if (patch.archived !== undefined) return rows.filter((row) => row.id !== id);
  return rows.map((row) => (row.id === id ? { ...row, ...patch } : row));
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
  const day = 86_400_000;
  const buckets: Group[] = [
    { label: "Pinned", threads: [] },
    { label: "Today", threads: [] },
    { label: "Yesterday", threads: [] },
    { label: "Last 7 days", threads: [] },
    { label: "Earlier", threads: [] },
  ];
  for (const thread of threads) {
    const at = startOfDay(new Date(thread.updated_at));
    const index = thread.pinned ? 0 : at >= today ? 1 : at >= today - day ? 2 : at >= today - 6 * day ? 3 : 4;
    buckets[index].threads.push(thread);
  }
  return buckets.filter((group) => group.threads.length > 0);
}

/** What the screen shows for a turn that was stored: its answer as it ended, with no steps (those live in the run log). */
export function viewFromStored(turn: StoredTurn): RunView {
  const status: RunView["status"] = turn.status === "finished" ? "done" : turn.status === "running" ? "stopped" : turn.status === "failed" ? "failed" : "stopped";
  return {
    status,
    runId: turn.run_id,
    text: turn.answer ?? "",
    steps: [],
    pending: [],
    denied: [],
    // A turn the server still lists as running, in a thread being reopened, was cut off with the page.
    error: turn.status === "failed" ? "That answer could not be finished." : undefined,
  };
}
