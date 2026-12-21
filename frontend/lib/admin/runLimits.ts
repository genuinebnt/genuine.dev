import { authed } from "./client";

/** The most one run of the owner's agents may use; a null number is the agent's own (AGENT-PLAN §13). */
export interface RunLimits {
  steps: number | null;
  seconds: number | null;
  tokens: number | null;
  cents: number | null;
}

export type LimitName = keyof RunLimits;

/** The four limits as the board's "Limits per run" lists them. The ranges are the server's. */
export const LIMIT_FIELDS: { name: LimitName; label: string; help: string; min: number; max: number }[] = [
  { name: "steps", label: "Steps", help: "Most model calls in one run.", min: 1, max: 100 },
  { name: "seconds", label: "Seconds", help: "Longest a run may take.", min: 10, max: 1800 },
  { name: "tokens", label: "Tokens", help: "Most words read and written in one run, counted in tokens.", min: 1000, max: 2_000_000 },
  { name: "cents", label: "Cents", help: "Most one run may cost.", min: 1, max: 1000 },
];

export const adminRunLimits = async (): Promise<RunLimits> => (await authed("/api/admin/agent/limits")).json();

export const adminPutRunLimits = async (limits: RunLimits): Promise<RunLimits> =>
  (await authed("/api/admin/agent/limits", { method: "PUT", body: JSON.stringify(limits) })).json();

export type ReadLimit = { ok: true; value: number | null } | { ok: false; problem: string };

/** What a limit field holds: blank is the agent's own, a whole number in range is a limit, anything else says why not. */
export function readLimit(text: string, field: { label: string; min: number; max: number }): ReadLimit {
  const trimmed = text.replace(/[,\s]/g, "");
  if (trimmed === "") return { ok: true, value: null };
  const value = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
  if (!(value >= field.min && value <= field.max)) {
    return { ok: false, problem: `${field.label} must be a whole number from ${field.min.toLocaleString("en")} to ${field.max.toLocaleString("en")}, or blank.` };
  }
  return { ok: true, value };
}

/** The text a saved limit is shown as. */
export const limitText = (value: number | null): string => (value === null ? "" : value.toLocaleString("en"));
