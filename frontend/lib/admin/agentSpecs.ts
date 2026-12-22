import { authed } from "./client";

/** The ranks a spec may ask for; the host's own ceiling decides which it gets. */
export const TIERS = ["T0", "T1", "T2", "T3"] as const;
export type Tier = (typeof TIERS)[number];

/** An agent spec as the server reads it (`agent_spec::AgentSpec`). Fields the form does not edit travel through untouched. */
export interface AgentSpec {
  name: string;
  version: number;
  role: string;
  route: { primary: string; fallback: string[] };
  skills: string[];
  packs: string[];
  tools_extra: string[];
  tier_ceiling: Tier;
  limits: { steps: number | null; tokens: number | null; output_tokens: number | null; cost_cents: number | null; wall_seconds: number | null; parallel_tools: number | null };
  stop: string[];
  memory: { read: string[]; propose: boolean };
  must_pass: string[];
}

export type CheckState = "pass" | "fail" | "note";
export interface SpecCheck {
  state: CheckState;
  text: string;
}

export interface SpecChecked {
  spec: AgentSpec | null;
  checks: SpecCheck[];
  ok: boolean;
  /** The spec as the TOML pane shows it. */
  canonical: string | null;
  content_hash: string | null;
  stored_version: number | null;
}

export interface StoredVersion {
  name: string;
  version: number;
  content_hash: string;
  note: string;
  created_at: string;
}

export interface StoredSpec extends StoredVersion {
  toml: string;
}

export const adminCheckSpec = async (toml: string): Promise<SpecChecked> =>
  (await authed("/api/admin/agent/specs/check", { method: "POST", body: JSON.stringify({ toml }) })).json();

export const adminRenderSpec = async (spec: AgentSpec): Promise<string> =>
  ((await (await authed("/api/admin/agent/specs/render", { method: "POST", body: JSON.stringify({ spec }) })).json()) as { toml: string }).toml;

export const adminSpecVersions = async (): Promise<StoredVersion[]> => (await authed("/api/admin/agent/specs")).json();

export const adminReadSpec = async (name: string, version: number): Promise<StoredSpec> =>
  (await authed(`/api/admin/agent/specs/${encodeURIComponent(name)}/${version}`)).json();

export const adminSaveSpec = async (toml: string, note: string): Promise<{ name: string; version: number; content_hash: string }> =>
  (await authed("/api/admin/agent/specs", { method: "POST", body: JSON.stringify({ toml, note }) })).json();

/** The versions that are turned on, by spec name. */
export const adminSpecsOn = async (): Promise<Record<string, number>> => (await authed("/api/admin/agent/spec-agents")).json();

/** Turns a stored version on as an agent; the server refuses one whose checks fail. */
export const adminTurnOnSpec = async (name: string, version: number): Promise<Record<string, number>> =>
  (await authed(`/api/admin/agent/spec-agents/${encodeURIComponent(name)}`, { method: "PUT", body: JSON.stringify({ version }) })).json();

export const adminTurnOffSpec = async (name: string): Promise<Record<string, number>> =>
  (await authed(`/api/admin/agent/spec-agents/${encodeURIComponent(name)}`, { method: "DELETE" })).json();

/** What "New spec" starts from: the smallest spec that reads, so the checks speak about the owner's edits. */
export const STARTER = `name = "my-agent"
version = 1
role = "my-agent"
route = { primary = "fast" }
packs = []
tier_ceiling = "T0"
stop = ["budget", "owner_cancel"]
`;

/** The same text with its top-level version changed, so "Save as v4" needs no second edit. */
export function withVersion(toml: string, version: number): string {
  return toml.replace(/^version\s*=\s*\d+\s*$/m, `version = ${version}`);
}

/** "tidy-notes, search" as the list it means; blanks and repeats drop out. */
export function listFromText(text: string): string[] {
  return [...new Set(text.split(/[,\n]/).map((item) => item.trim()).filter(Boolean))];
}

/** The form's fields, which are the ones a spec most often changes. */
export interface SpecForm {
  role: string;
  route: string;
  skills: string;
  packs: string[];
  tools: string;
  tier: Tier;
  steps: string;
  cost: string;
}

export function formFromSpec(spec: AgentSpec): SpecForm {
  return {
    role: spec.role,
    route: spec.route.primary,
    skills: spec.skills.join(", "),
    packs: spec.packs,
    tools: spec.tools_extra.join(", "),
    tier: spec.tier_ceiling,
    steps: spec.limits.steps === null ? "" : String(spec.limits.steps),
    cost: spec.limits.cost_cents === null ? "" : String(spec.limits.cost_cents),
  };
}

const wholeOrNull = (text: string): number | null => {
  const value = Number(text.trim());
  return text.trim() !== "" && Number.isInteger(value) && value > 0 ? value : null;
};

/** The spec with the form's fields applied; everything the form does not show stays as it was. */
export function specFromForm(spec: AgentSpec, form: SpecForm): AgentSpec {
  return {
    ...spec,
    role: form.role.trim(),
    route: { ...spec.route, primary: form.route.trim() },
    skills: listFromText(form.skills),
    packs: form.packs,
    tools_extra: listFromText(form.tools),
    tier_ceiling: form.tier,
    limits: { ...spec.limits, steps: wholeOrNull(form.steps), cost_cents: wholeOrNull(form.cost) },
  };
}

export interface DiffLine {
  kind: "same" | "added" | "removed";
  text: string;
}

/** A line diff by longest common subsequence: what the board's "Diff v2 → v3" lists. Specs are short, so the table is small. */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.split("\n");
  const b = after.split("\n");
  const table: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ kind: "same", text: a[i] });
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      out.push({ kind: "removed", text: a[i++] });
    } else {
      out.push({ kind: "added", text: b[j++] });
    }
  }
  while (i < a.length) out.push({ kind: "removed", text: a[i++] });
  while (j < b.length) out.push({ kind: "added", text: b[j++] });
  return out;
}

/** Versions of one name, newest first, from the flat list the server sends. */
export function versionsOf(all: StoredVersion[], name: string): StoredVersion[] {
  return all.filter((version) => version.name === name).sort((x, y) => y.version - x.version);
}

/** The names that have a stored version, in order. */
export const namesOf = (all: StoredVersion[]): string[] => [...new Set(all.map((version) => version.name))].sort();
