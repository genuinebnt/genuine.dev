import { API } from "../api";
import { getToken } from "../auth/session";
import { AgentRefused } from "./client";

/** One class of run: how many are going of how many may. */
export type ClassLoad = { class: "interactive" | "edit" | "check" | "background"; live: number; limit: number };

/** Something the server did on purpose to protect the owner or itself, in plain words. */
export type Decision = { at_ms: number; what: string; why: string };

/** What the assistant is doing to the server now (Settings, AI, Capacity). */
export type Capacity = {
  runs_now: number;
  visitor_runs: number;
  start_delay_p99_ms: number | null;
  start_delay_budget_ms: number;
  memory_used_bytes: number;
  memory_budget_bytes: number;
  event_loop_stall_ms: number;
  event_loop_limit_ms: number;
  classes: ClassLoad[];
  model_calls: { in_flight: number; limit: number; max: number };
  owner_typing: boolean;
  decisions: Decision[];
};

export async function getCapacity(signal?: AbortSignal): Promise<Capacity> {
  const res = await fetch(`${API}/api/admin/agent/capacity`, { headers: { authorization: `Bearer ${getToken() ?? ""}` }, cache: "no-store", signal });
  if (!res.ok) throw new AgentRefused(res.status, "The assistant's capacity couldn't be loaded.");
  return (await res.json()) as Capacity;
}

/** How full something is, 0 to 100 as a whole number; 0 when it has no limit to be full against. */
export function fullness(used: number, of: number): number {
  if (of <= 0) return 0;
  return Math.min(100, Math.round((used / of) * 100));
}

/** A duration in milliseconds as the page states budgets: "18 ms", "0.4 ms", or a dash when nothing was measured. */
export function millis(value: number | null): string {
  if (value === null) return "–";
  return value >= 10 ? `${Math.round(value)} ms` : `${Number(value.toFixed(1))} ms`;
}

/** "1 interactive · 1 background": the classes that have something running, in the board's order; "none" when idle. */
export function runsByClass(classes: ClassLoad[]): string {
  const going = classes.filter((row) => row.live > 0).map((row) => `${row.live} ${row.class}`);
  return going.length > 0 ? going.join(" · ") : "none going";
}

/** The tone of a figure measured against its budget: calm under it, a warning at it, bad over it. */
export function tone(value: number | null, budget: number): "ok" | "warn" | "bad" {
  if (value === null || value <= budget * 0.5) return "ok";
  return value <= budget ? "warn" : "bad";
}
