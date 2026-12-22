import { API } from "../api";
import { getToken } from "../auth/session";
import { took } from "./steps";

/** What an agent's longer runs usually take and cost, read from its own history (docs/AGENT-PLAN.md §53). */
export type Estimate = { runs: number; p50_ms: number; p90_ms: number; cost_p50_micros: number };

/** The estimate for `agent` (the owner's assistant when left out), or null while there is too little history to say. */
export async function loadEstimate(agent?: string): Promise<Estimate | null> {
  const query = agent ? `?agent=${encodeURIComponent(agent)}` : "";
  const res = await fetch(`${API}/api/admin/agent/estimate${query}`, { headers: { authorization: `Bearer ${getToken() ?? ""}` }, cache: "no-store" });
  if (!res.ok) return null;
  return (await res.json()) as Estimate | null;
}

/** "40 s to 2 min": a range, never a single number or a percentage, because the history is a spread and not a promise. */
export function usualRange(estimate: Estimate): string {
  const low = rounded(estimate.p50_ms);
  const high = rounded(estimate.p90_ms);
  return low === high ? `about ${low}` : `${low} to ${high}`;
}

function rounded(ms: number): string {
  if (ms < 60_000) return took(Math.round(ms / 5_000) * 5_000 || 5_000);
  const minutes = ms / 60_000;
  return `${minutes < 10 ? Math.round(minutes * 2) / 2 : Math.round(minutes)} min`;
}

/** What the middle run cost, in cents, as the run line writes it. */
export function usualCost(estimate: Estimate): string {
  const cents = estimate.cost_p50_micros / 10_000;
  return cents < 0.1 ? "under 0.1 ¢" : `about ${cents.toFixed(cents < 10 ? 1 : 0)} ¢`;
}
