import { authed } from "./client";
import { twoDigits } from "../dates";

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
  /** The agent deploys new commits on master by itself. */
  auto: boolean;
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

export type GithubRoute = { repository: string; token_hint: string | null };

export type DeployOverview = {
  agent: AgentAvailability;
  github: GithubRoute;
  /** The commit the running server was built from. */
  build: string | null;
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

export async function setAutoDeploy(on: boolean, passphrase: string): Promise<void> {
  await authed("/api/admin/deploy/auto", { method: "PUT", body: JSON.stringify({ on, passphrase }) });
}

export const saveDeployToken = async (token: string): Promise<GithubRoute> =>
  (await authed("/api/admin/deploy/token", { method: "PUT", body: JSON.stringify({ token }) })).json();

export const removeDeployToken = async (): Promise<GithubRoute> =>
  (await authed("/api/admin/deploy/token", { method: "DELETE" })).json();

/** Fine-grained token page with the name, owner and permission filled in; the repository is picked by hand. */
export const newTokenUrl = (repository: string): string =>
  `https://github.com/settings/personal-access-tokens/new?name=genuine.dev+deploy&target_name=${repository.split("/")[0]}&actions=write`;

export const workflowRunsUrl = (repository: string): string => `https://github.com/${repository}/actions/workflows/ci.yml`;

export const shortSha = (sha: string | null): string => (sha ? sha.slice(0, 7) : "unknown");

/** `48 s`, `1 m 31 s`: how long a deploy took, or has taken so far. */
export function durationLabel(startedAt: string, finishedAt: string | null, now: Date): string {
  const seconds = Math.max(0, Math.round(((finishedAt ? new Date(finishedAt) : now).getTime() - new Date(startedAt).getTime()) / 1000));
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} m ${twoDigits(seconds % 60)} s`;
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

/** `route` is what "Deploy latest" goes through; only the agent can roll back. */
export type Controls = { canDeploy: boolean; canRollBack: boolean; route: "agent" | "github" | null; reason: string | null };

/** What the buttons may do, and the one sentence that says why they are off. */
export function controlsFor(overview: DeployOverview | null): Controls {
  const off = (reason: string | null): Controls => ({ canDeploy: false, canRollBack: false, route: null, reason });
  if (!overview) return off(null);
  const { agent, state } = overview;
  if (agent.status === "ready" && state) {
    if (state.busy) return off("A deploy is running.");
    return { canDeploy: true, canRollBack: Boolean(state.previous_release), route: "agent", reason: null };
  }
  if (overview.github.token_hint) return { canDeploy: true, canRollBack: false, route: "github", reason: null };
  if (agent.status === "not_configured") return off("Deploy is off: add a GitHub token below.");
  return off("Deploy is off: the deploy agent is not answering.");
}

/** The log arrives in chunks of bytes; a chunk may end mid-line, so the unfinished tail waits for the next chunk. */
export function appendLog(lines: string[], tail: string, chunk: string): { lines: string[]; tail: string } {
  const text = tail + chunk;
  const parts = text.split("\n");
  return { lines: [...lines, ...parts.slice(0, -1)], tail: parts[parts.length - 1] };
}
