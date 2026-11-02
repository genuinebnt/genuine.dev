import { authed } from "./client";

export type DeployRecord = {
  id: string;
  action: "deploy" | "rollback";
  sha: string;
  requested_by: string;
  started_at: string;
  finished_at: string | null;
  exit_code: number | null;
  status: "running" | "succeeded" | "failed" | "interrupted";
};

export type AgentState = {
  head: string | null;
  previous_release: string | null;
  busy: boolean;
  current: DeployRecord | null;
  history: DeployRecord[];
};

export type UpstreamCommit = { sha: string; author: string; committed_at: string; subject: string };

export type Upstream = {
  head: string | null;
  latest: string | null;
  behind: number;
  commits: UpstreamCommit[];
  fetch_error: string | null;
};

export type AgentAvailability = { status: "ready" } | { status: "not_configured" } | { status: "unreachable"; reason: string };

export type DeployOverview = {
  agent: AgentAvailability;
  github_repository: string | null;
  state: AgentState | null;
  upstream: Upstream | null;
};

export type LogChunk = { offset: number; text: string; finished: boolean; status: DeployRecord["status"] };

export const fetchDeployOverview = async (): Promise<DeployOverview> => (await authed("/api/admin/deploy")).json();

export const fetchDeployLog = async (deployId: string, offset: number): Promise<LogChunk> =>
  (await authed(`/api/admin/deploys/${deployId}/log?offset=${offset}`)).json();

/** `target` is `latest`, `rollback` or a commit sha; the passphrase is asked again because this changes production. */
export async function startDeploy(
  target: string,
  passphrase: string,
  via: "agent" | "github" = "agent",
): Promise<{ deploy_id: string | null }> {
  return (await authed(`/api/admin/deploys/${target}`, { method: "POST", body: JSON.stringify({ passphrase, via }) })).json();
}

export const shortSha = (sha: string | null): string => (sha ? sha.slice(0, 7) : "unknown");

/** `48 s`, `1 m 31 s`: how long a deploy took, or has taken so far. */
export function durationLabel(startedAt: string, finishedAt: string | null, now: Date): string {
  const seconds = Math.max(0, Math.round(((finishedAt ? new Date(finishedAt) : now).getTime() - new Date(startedAt).getTime()) / 1000));
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} m ${String(seconds % 60).padStart(2, "0")} s`;
}

export const RESULT_LABEL: Record<DeployRecord["status"], string> = {
  running: "Running",
  succeeded: "Live",
  failed: "Failed",
  interrupted: "Interrupted",
};

/** A rollback that succeeded reads "Rolled back", not "Live", so the history says what happened. */
export function resultLabel(record: DeployRecord): string {
  return record.action === "rollback" && record.status === "succeeded" ? "Rolled back" : RESULT_LABEL[record.status];
}

export type Controls = { canDeploy: boolean; canRollBack: boolean; reason: string | null };

/** What the buttons may do, and the one sentence that says why they are off. */
export function controlsFor(overview: DeployOverview | null): Controls {
  const off = (reason: string): Controls => ({ canDeploy: false, canRollBack: false, reason });
  if (!overview) return off("Loading…");
  if (overview.agent.status === "not_configured") return off("Deploy is off: the deploy agent is not set up on the server.");
  if (overview.agent.status === "unreachable") return off("Deploy is off: the deploy agent is not answering.");
  const state = overview.state;
  if (!state) return off("Deploy is off: the deploy agent is not answering.");
  if (state.busy) return off("A deploy is running.");
  return { canDeploy: true, canRollBack: Boolean(state.previous_release), reason: null };
}

/** The log arrives in chunks of bytes; a chunk may end mid-line, so the unfinished tail waits for the next chunk. */
export function appendLog(lines: string[], tail: string, chunk: string): { lines: string[]; tail: string } {
  const text = tail + chunk;
  const parts = text.split("\n");
  return { lines: [...lines, ...parts.slice(0, -1)], tail: parts[parts.length - 1] };
}
