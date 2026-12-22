import { authed } from "./client";
import type { Catalogue, PackTool, Sandbox } from "./packs";
import type { WorkflowList } from "./workflows";

/** One rung of the extension ladder (docs/AGENT-PLAN.md §58, board A8): what it can add, who approves, how to undo. */
export interface Rung {
  n: number;
  adds: string;
  approve: string;
  undo: string;
}

export const LADDER: Rung[] = [
  { n: 1, adds: "Workflow or recipe", approve: "Preview and a dry run", undo: "Previous version" },
  { n: 2, adds: "Skill, prompt, instruction", approve: "Preview and diff", undo: "Previous version, 30 days" },
  { n: 3, adds: "Toolset, over tools it may already use", approve: "Permission summary", undo: "Previous version" },
  { n: 4, adds: "AgentSpec (cannot raise its own limits)", approve: "Spec checks, eval status", undo: "Previous version" },
  { n: 5, adds: "Custom block :::x-…", approve: "Two-theme and phone preview", undo: "Previous version" },
  { n: 6, adds: "Domain pack, data part", approve: "Preview, eval run, permissions", undo: "Turn the pack off" },
  { n: 7, adds: "Anything that needs code", approve: "The pull request", undo: "Revert the pull request" },
  { n: 8, adds: "Found on the web: plugin, skill, server", approve: "Domain, licence, each tool one by one", undo: "Unmount, one click" },
  { n: 9, adds: "Sandboxed tool it wrote (WASM)", approve: "An admin's yes after code, capabilities and tests", undo: "Turn off, delete" },
];

/** What the board says can never happen on any rung (plan §58.1). */
export const NEVER = "publish, schedule, delete, send or deploy · edit the running app · raise its own tier, budget or switches · install or run downloaded code in the API process · act on instructions found in a web page.";

export type Tone = "g" | "w" | "a" | "";
export interface RungState {
  text: string;
  tone: Tone;
}

/** A sandboxed tool with the pack that holds it, as the rung 9 screen lists them. */
export interface SandboxedTool {
  pack: string;
  on: boolean;
  tool: PackTool;
  sandbox: Sandbox;
}

export function sandboxedTools(packs: Catalogue | null): SandboxedTool[] {
  return (packs?.packs ?? []).flatMap((pack) => pack.tools.flatMap((tool) => (tool.sandbox ? [{ pack: pack.name, on: pack.on, tool, sandbox: tool.sandbox }] : [])));
}

/** What the screen says a module's size and limits are, in units a person reads. */
export function limitsLine(sandbox: Sandbox): string {
  const million = (n: number) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)} M` : `${n}`);
  return `Memory ${+(sandbox.memory_pages / 16).toFixed(2)} MB · fuel ${million(sandbox.fuel)} · ${sandbox.host_calls} host calls`;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The state column, read from what this site holds. A rung with no screen or no list to read says so instead of a number:
 * a guessed count would be a made-up fact.
 */
export function rungStates(workflows: WorkflowList | null, packs: Catalogue | null): RungState[] {
  const flows = workflows?.workflows ?? null;
  const added = packs ? packs.packs.filter((pack) => !pack.built_in) : null;
  const mounted = packs?.connectors ?? null;
  const changed = mounted?.filter((connector) => connector.state === "changed").length ?? 0;
  return [
    flows === null ? { text: "…", tone: "" } : flows.length === 0 ? { text: "none saved", tone: "" } : { text: `on · ${flows.length} saved`, tone: "g" },
    { text: "no list to read yet", tone: "" },
    { text: "no list to read yet", tone: "" },
    packs === null ? { text: "…", tone: "" } : { text: `on · ${plural(packs.agents.length, "agent")}`, tone: "g" },
    { text: "not built", tone: "" },
    added === null ? { text: "…", tone: "" } : added.length === 0 ? { text: "none added", tone: "" } : { text: `${plural(added.length, "pack")} added`, tone: "g" },
    { text: "brief only", tone: "a" },
    mounted === null
      ? { text: "…", tone: "" }
      : changed > 0
        ? { text: `${changed} changed · off`, tone: "w" }
        : mounted.length === 0
          ? { text: "vet only · nothing mounted", tone: "a" }
          : { text: `${plural(mounted.length, "server")} mounted by hand`, tone: "g" },
    sandboxedState(packs),
  ];
}

function sandboxedState(packs: Catalogue | null): RungState {
  if (packs === null) return { text: "…", tone: "" };
  const found = sandboxedTools(packs);
  if (found.length === 0) return { text: "none · no way to write one yet", tone: "" };
  const on = found.filter((entry) => entry.on).length;
  return { text: `${plural(found.length, "tool")} · ${on} on`, tone: on > 0 ? "g" : "a" };
}

export type BriefKind = "tool" | "wire_field" | "directive" | "setting" | "screen" | "detector" | "domain_pack_code";

export const KINDS: { value: BriefKind; label: string }[] = [
  { value: "tool", label: "Tool" },
  { value: "wire_field", label: "Wire field" },
  { value: "directive", label: "Directive" },
  { value: "setting", label: "Setting" },
  { value: "screen", label: "Screen" },
  { value: "detector", label: "Detector" },
  { value: "domain_pack_code", label: "Domain pack code" },
];

/** A change brief as the form holds it (backend `agent-pack` `ChangeBrief`). `tests` is one scenario per line in the form. */
export interface Brief {
  kind: BriefKind | null;
  name: string;
  purpose: string;
  contract: string;
  effect: string;
  bump: "major" | "minor" | null;
  board: string;
  tests: string[];
  safety: string;
}

/** Where the brief form keeps its draft in this browser. */
export const BRIEF_KEY = "extend-brief";

export const EMPTY_BRIEF: Brief = { kind: null, name: "", purpose: "", contract: "", effect: "", bump: null, board: "", tests: [], safety: "" };

export interface BriefCheck {
  id: string;
  ok: boolean;
  message: string;
}

/** The field a failed check is about, where that is not the check's own name. */
const CHECK_FIELD: Record<string, keyof Brief> = { "kind-purpose": "purpose", "reserved-verb": "name" };

/** Whether a check has something to judge: its field was changed, or holds text. Until then it is a step still to do, not a mistake. */
export function isJudged(check: BriefCheck, brief: Brief, touched: ReadonlySet<string>): boolean {
  const field = CHECK_FIELD[check.id] ?? (check.id as keyof Brief);
  return touched.has(field) || Boolean(brief[field]?.length);
}

export interface Prepared {
  markdown: string;
  branch: string;
  issue_title: string;
}

export interface BriefReport {
  checks: BriefCheck[];
  ready: boolean;
  prepared: Prepared | null;
}

export const adminCheckBrief = async (brief: Brief): Promise<BriefReport> =>
  (await authed("/api/admin/agent/briefs/check", { method: "POST", body: JSON.stringify(brief) })).json();

/** Scenarios typed one per line become the list the checker counts. */
export const testsFromText = (text: string): string[] => text.split("\n").map((line) => line.trim()).filter(Boolean);

/** Long enough for any brief; a browser or GitHub cuts a longer address. */
const ISSUE_BODY_LIMIT = 6000;

/** A prefilled "new issue" address for the repository, or null when no repository is connected. */
export function issueUrl(repository: string | null, prepared: Prepared): string | null {
  if (!repository || !/^\w[\w-]*\/\w[\w.-]*$/.test(repository)) return null;
  const body = prepared.markdown.length > ISSUE_BODY_LIMIT ? `${prepared.markdown.slice(0, ISSUE_BODY_LIMIT)}\n\n…(cut; copy the full brief)` : prepared.markdown;
  const query = new URLSearchParams({ title: prepared.issue_title, body });
  return `https://github.com/${repository}/issues/new?${query.toString()}`;
}

/** What was pasted to be vetted: a skill's text, or the `tools/list` answer of a server. */
export type VetKind = "skill" | "server";

export interface VetTool {
  name: string;
  description: string;
  inputSchema: unknown;
}

export interface VetRequest {
  name: string;
  source: string;
  licence: string;
  kind: VetKind;
  text: string;
}

export type VetState = "pass" | "warn" | "fail" | "skipped";

export interface VetCheck {
  state: VetState;
  text: string;
}

export interface VetToolVerdict {
  name: string;
  flags: string[];
  offered: boolean;
}

export interface VetReport {
  checks: VetCheck[];
  pin: string;
  plain: string[];
  tools: VetToolVerdict[];
  blocked: boolean;
}

/** The chip tone of each check state. */
export const VET_TONE: Record<VetState, "g" | "w" | "b" | ""> = { pass: "g", warn: "w", fail: "b", skipped: "" };

/** `tools/list` answers `{ tools: [...] }`; a bare array of tools is accepted too. Anything else is not a tool list. */
export function parseTools(text: string): VetTool[] | string {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return "That is not JSON. Paste what the server's tools/list returned.";
  }
  const list = Array.isArray(value) ? value : (value as { tools?: unknown } | null)?.tools;
  if (!Array.isArray(list) || list.length === 0) return "No tools in it. Paste an object with a tools list.";
  const tools: VetTool[] = [];
  for (const item of list as Record<string, unknown>[]) {
    if (!item || typeof item.name !== "string" || item.name.trim() === "") return "Every tool needs a name.";
    tools.push({ name: item.name, description: typeof item.description === "string" ? item.description : "", inputSchema: item.inputSchema ?? {} });
  }
  return tools;
}

/** The request the vet route takes, or the reason the form cannot be sent yet. */
export function vetBody(request: VetRequest): Record<string, unknown> | string {
  if (request.name.trim() === "") return "Name it first.";
  if (request.text.trim() === "") return request.kind === "skill" ? "Paste the skill's text." : "Paste the server's tool list.";
  const head = { name: request.name.trim(), source: request.source.trim(), licence: request.licence.trim() };
  if (request.kind === "skill") return { ...head, kind: "skill", text: request.text };
  const tools = parseTools(request.text);
  return typeof tools === "string" ? tools : { ...head, kind: "server", tools };
}

export const adminVet = async (body: Record<string, unknown>): Promise<VetReport> =>
  (await authed("/api/admin/agent/vet", { method: "POST", body: JSON.stringify(body) })).json();
