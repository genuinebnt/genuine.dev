import { plural } from "../plural";
import { authed } from "./client";

/** Wire shapes of `GET /api/admin/agent/packs` (backend `infra/agent/catalogue.rs`). */
export type Tier = "T0" | "T1" | "T2" | "T3";
export type Effect = "read" | "propose" | "external";

export interface PackTool {
  name: string;
  title: string | null;
  tier: Tier;
  effect: Effect;
  audiences: string[];
  requires_owner: boolean;
  /** Calls to it are allowed; the owner may switch a misbehaving tool off for everyone. */
  on: boolean;
  /** When it is on for only some runs: how many in a hundred. */
  share: number | null;
  /** For a tool the browser runs: its action in the browser's registry. */
  client_action: string | null;
  /** For a sandboxed (WASM) tool: what the owner reviews. */
  sandbox?: Sandbox | null;
}

export interface Sandbox {
  module: string;
  sha256: string;
  bytes: number;
  /** The host functions the contract lets it call. */
  allowed: { name: string; verb: string; path: string }[];
  /** What the module imports, as it says. */
  imports: string[];
  exports: string[];
  readable: boolean;
  fuel: number;
  memory_pages: number;
  host_calls: number;
  timeout_ms: number | null;
  output_cap_bytes: number | null;
}

export interface Quota {
  runs_per_day?: number | null;
  tokens_per_day?: number | null;
  cost_micros_per_day?: number | null;
  tool_calls_per_minute?: number | null;
}

export interface Pack {
  name: string;
  version: number;
  description: string;
  built_in: boolean;
  /** A tool server connected in Settings. */
  server: boolean;
  needs: string[];
  tools: PackTool[];
  memory_scopes: string[];
  quota: Record<string, Quota>;
  /** The owner can switch it off: not a pack that holds an agent. */
  switchable: boolean;
  /** The owner's assistant is given its tools. */
  on: boolean;
}

export interface PackAgent {
  name: string;
  domain: string;
  audience: string;
  version: number;
  packs: string[];
  tier_ceiling: Tier;
  steps: number | null;
}

export type ConnectorState = "ready" | "not_tried" | "unavailable" | "changed";

export interface PackConnector {
  domain: string;
  name: string;
  kind: "http" | "mcp";
  origin: string;
  audiences: string[];
  state: ConnectorState;
  detail: string[];
  pinned: number;
  /** Pinned tools the server offers differently now. */
  changes: { tool: string; offered_sha256: string | null }[];
}

export interface Catalogue {
  packs: Pack[];
  agents: PackAgent[];
  connectors: PackConnector[];
  refused: { name: string; why: string }[];
}

/** Switches a pack on or off for the owner's assistant; the next run is built without its tools. */
export const adminSwitchPack = async (name: string, on: boolean): Promise<void> => {
  await authed(`/api/admin/agent/packs/${encodeURIComponent(name)}/switch`, { method: "POST", body: JSON.stringify({ on }) });
};

/** Switches one tool on or off for every run; a call to a switched-off tool is refused at once. */
export const adminSwitchTool = async (name: string, on: boolean, percent?: number): Promise<void> => {
  await authed(`/api/admin/agent/tools/${encodeURIComponent(name)}/switch`, { method: "POST", body: JSON.stringify({ on, percent }) });
};

/** One row of `GET /api/admin/agent/tools/usage`: how often a tool was asked for in the last 30 days. */
export interface ToolUse {
  tool: string;
  calls: number;
  last_at: string;
}

export const adminToolUsage = async (): Promise<ToolUse[]> => (await authed("/api/admin/agent/tools/usage")).json();

/** The count by tool name; a tool nobody asked for is absent. */
export const usageByTool = (rows: ToolUse[]): Map<string, number> => new Map(rows.map((row) => [row.tool, row.calls]));

/** "12 calls in 30 days", or "not used in 30 days" for a tool nobody asked for. */
export function usageWords(calls: number | undefined): string {
  if (!calls) return "not used in 30 days";
  return `${plural(calls, "call")} in 30 days`;
}

export const adminPacks = async (): Promise<Catalogue> => (await authed("/api/admin/agent/packs")).json();

/** The ranks a pack's tools reach: "T1", or "T0 to T2". */
export function tierRange(tools: PackTool[]): string {
  if (tools.length === 0) return "no tools";
  const ranks = tools.map((tool) => Number(tool.tier.slice(1)));
  const low = Math.min(...ranks);
  const high = Math.max(...ranks);
  return low === high ? `T${low}` : `T${low} to T${high}`;
}

/** What a pack's tools can do to the world, in one phrase. */
export function effectWords(tools: PackTool[]): string {
  if (tools.length === 0) return "";
  if (tools.every((tool) => tool.effect === "read")) return "read only";
  if (tools.some((tool) => tool.effect === "external")) return "reaches outside";
  return "reads and proposes";
}

export function toolCount(pack: Pack): string {
  return pack.tools.length === 1 ? "1 tool" : `${pack.tools.length} tools`;
}

/** The limits a contract sets, one phrase per audience. */
export function quotaWords(quota: Record<string, Quota>): string[] {
  const out: string[] = [];
  for (const [audience, q] of Object.entries(quota)) {
    const parts: string[] = [];
    if (q.runs_per_day != null) parts.push(`${q.runs_per_day} runs a day`);
    if (q.tokens_per_day != null) parts.push(`${q.tokens_per_day.toLocaleString("en-US")} tokens a day`);
    if (q.cost_micros_per_day != null) parts.push(`$${(q.cost_micros_per_day / 1_000_000).toFixed(2)} a day`);
    if (q.tool_calls_per_minute != null) parts.push(`${q.tool_calls_per_minute} tool calls a minute`);
    if (parts.length > 0) out.push(`${audience}: ${parts.join(", ")}`);
  }
  return out;
}

export function connectorWords(connector: PackConnector): string {
  switch (connector.state) {
    case "ready":
      return "ready";
    case "not_tried":
      return connector.kind === "mcp" ? "not used yet" : "ready";
    case "unavailable":
      return "can't be used";
    case "changed":
      return "schema changed";
  }
}

/** The agents sorted with the owner's first, then by name. */
export function agentsFor(agents: PackAgent[]): PackAgent[] {
  return [...agents].sort((a, b) => (a.audience === b.audience ? a.name.localeCompare(b.name) : a.audience === "admin" ? -1 : 1));
}

/** Approves the schema an MCP server now offers for a pinned tool. The hash is the one the screen showed, so a schema that changed again is refused. */
export async function adminApproveTool(connector: PackConnector, tool: string, schemaSha256: string): Promise<void> {
  await authed("/api/admin/agent/connectors/approve", {
    method: "POST",
    body: JSON.stringify({ domain: connector.domain, connector: connector.name, tool, schema_sha256: schemaSha256 }),
  });
}

/** The first eight characters of a schema hash: enough to tell two apart on a screen. */
export const shortHash = (hash: string): string => hash.slice(0, 8);

/** One row of `GET /api/admin/agent/skills`. */
export interface SkillRow {
  name: string;
  description: string;
  source: "built_in" | "imported";
  /** The assistant has it: always for a built-in one, once turned on for an imported one. */
  on: boolean;
}

/** What importing one skill came to (`POST /api/admin/agent/skills/import`). */
export interface ImportedSkill {
  folder: string;
  name: string | null;
  problems: string[];
  /** Kept, switched off. */
  kept: boolean;
}

export const adminSkills = async (): Promise<SkillRow[]> => (await authed("/api/admin/agent/skills")).json();

/** Sends a `SKILL.md` or a zip of skill folders; each skill that passes the checks is kept, switched off. */
export const adminImportSkills = async (file: File): Promise<ImportedSkill[]> =>
  (await authed("/api/admin/agent/skills/import", { method: "POST", body: file, headers: { "content-type": "application/octet-stream" } })).json();

export const adminSwitchSkill = async (name: string, on: boolean): Promise<void> => {
  await authed(`/api/admin/agent/skills/${encodeURIComponent(name)}/switch`, { method: "POST", body: JSON.stringify({ on }) });
};

export const adminRemoveSkill = async (name: string): Promise<void> => {
  await authed(`/api/admin/agent/skills/${encodeURIComponent(name)}`, { method: "DELETE" });
};

/** Hands the browser one skill as a `SKILL.md`, or every skill as a zip; the routes need the sign-in header, so a plain link cannot fetch them. */
export async function downloadSkills(name: string | null): Promise<void> {
  const path = name === null ? "/api/admin/agent/skills.zip" : `/api/admin/agent/skills/${encodeURIComponent(name)}/export`;
  const blob = await (await authed(path)).blob();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name === null ? "skills.zip" : `${name}-SKILL.md`;
  link.click();
  URL.revokeObjectURL(link.href);
}

/** One line per skill of an import: kept, or why not. */
export function importLines(results: ImportedSkill[]): { label: string; ok: boolean; why: string }[] {
  return results.map((result) => ({
    label: result.name ?? (result.folder || "this file"),
    ok: result.kept,
    why: result.kept ? "passes every check; kept switched off" : result.problems.join("; ") || "was not kept",
  }));
}

/** What a reload did to one extra pack (`POST /api/admin/agent/packs/reload`). */
export interface PackReload {
  pack: string;
  status: "added" | "changed" | "unchanged" | "removed" | "refused";
  from_version: number | null;
  to_version: number | null;
  changes: string[];
  why: string | null;
}

export interface ReloadReport {
  folder: string | null;
  packs: PackReload[];
}

/** Reads the extra packs folder again. Runs already going are not touched; new runs see what was accepted. */
export const adminReloadPacks = (): Promise<ReloadReport> =>
  authed("/api/admin/agent/packs/reload", { method: "POST" }).then((response) => response.json() as Promise<ReloadReport>);

const RELOAD_WORDS: Record<PackReload["status"], string> = {
  added: "added",
  changed: "changed",
  unchanged: "same as before",
  removed: "removed",
  refused: "kept as it was",
};

/** One line of the reload result: what happened to a pack and why. */
export function reloadLine(row: PackReload): { label: string; detail: string } {
  const versions =
    row.status === "changed" && row.from_version !== null && row.to_version !== null
      ? `v${row.from_version} → v${row.to_version}`
      : row.to_version !== null
        ? `v${row.to_version}`
        : "";
  const detail = row.why ?? (row.changes.length > 0 ? row.changes.join(", ") : "");
  return { label: `${RELOAD_WORDS[row.status]}: ${row.pack}${versions ? ` ${versions}` : ""}`, detail };
}
