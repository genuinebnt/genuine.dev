import { authed } from "./client";

/** Wire shapes of `/api/admin/agent/workflows` (backend `api/agent_workflows.rs`, crate `agent-workflow`). */
export type WorkflowTrigger =
  | { kind: "manual" }
  | { kind: "schedule"; rule: string; zone: string }
  | { kind: "event"; events: string[] }
  | { kind: "idle"; days: number }
  | { kind: "state"; check: string; args?: Record<string, number>; when: Predicate }
  | { kind: "chained"; after: string };

export type Predicate =
  | { kind: "compare"; fact: string; op: "eq" | "ne" | "gt" | "gte" | "lt" | "lte"; value: number }
  | { kind: "all" | "any"; of: Predicate[] };

/** The steps the editor has fields for. */
export type EditableStep =
  | { kind: "agent"; id: string; agent?: string | null; prompt: string }
  | { kind: "notify"; id: string; title: string; body: string; href?: string | null };

/** Steps the editor shows as one line and keeps as they are: a starter or a saved workflow may hold them, the canvas will edit them. */
export type OtherStep =
  | { kind: "check"; id: string; check: string; args?: Record<string, number> }
  | { kind: "wait"; id: string; minutes: number }
  | { kind: "branch"; id: string; when: Predicate; then: WorkflowStep[]; otherwise: WorkflowStep[] }
  | { kind: "map"; id: string; over: string; max: number; body: WorkflowStep }
  | { kind: "retry"; id: string; attempts: number; backoff_seconds: number; body: WorkflowStep }
  | { kind: "prepare"; id: string; dialog: "schedule" | "publish"; document: { from: "event" | "item" } | { from: "check"; check: string } };

export type WorkflowStep = EditableStep | OtherStep;

export const isEditable = (step: WorkflowStep): step is EditableStep => step.kind === "agent" || step.kind === "notify";

export type MissedPolicy = "skip" | "run_once" | "run_all";
export type OverlapPolicy = "skip" | "queue_one" | "cancel_old";

export interface Workflow {
  name: string;
  description: string;
  trigger: WorkflowTrigger;
  steps: WorkflowStep[];
  missed: MissedPolicy;
  overlap: OverlapPolicy;
  limits: { cost_micros_per_run?: number | null; cost_micros_per_month?: number | null };
}

export type SlotState = "due" | "waiting" | "running" | "done" | "failed" | "skipped" | "missed" | "stopped";

export interface WorkflowSlot {
  id: string;
  trigger: "schedule" | "event" | "manual";
  due_at: string;
  version: number;
  state: SlotState;
  note: string | null;
  thread_id: string | null;
  cost_micros: number;
  started_at: string | null;
  ended_at: string | null;
}

export interface WorkflowItem {
  name: string;
  enabled: boolean;
  version: number;
  hash: string;
  workflow: Workflow;
  consecutive_failures: number;
  disabled_reason: string | null;
  /** The next five times a schedule fires, as RFC 3339 text. */
  next: string[];
  recent: WorkflowSlot[];
}

export interface Starter {
  key: string;
  title: string;
  summary: string;
  workflow: Workflow;
}

export interface WorkflowList {
  workflows: WorkflowItem[];
  events: string[];
  agents: string[];
  starters: Starter[];
}

export interface Estimate {
  micros: number;
  /** True when some agent step has not run yet, so its cost is a guess. */
  assumed: boolean;
  over_run_limit: boolean;
}

export interface WorkflowPreview {
  problems: string[];
  next: string[];
  estimate: Estimate | null;
}

export interface DryStep {
  id: string;
  kind: string;
  summary: string;
  input: string | null;
  micros: number;
  assumed: boolean;
}

export interface DryRun {
  steps: DryStep[];
  expected_micros: number;
  worst_case_micros: number;
  assumed: boolean;
  over_run_limit: boolean;
  fault: string | null;
}

const BASE = "/api/admin/agent/workflows";
const send = (path: string, method: string, body?: unknown) =>
  authed(`${BASE}${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export const adminWorkflows = async (): Promise<WorkflowList> => (await authed(BASE)).json();
export const adminPreviewWorkflow = async (workflow: Workflow): Promise<WorkflowPreview> =>
  (await send("/preview", "POST", workflow)).json();
export const adminDryRunWorkflow = async (workflow: Workflow): Promise<DryRun> => (await send("/dry-run", "POST", workflow)).json();
export const adminSaveWorkflow = async (workflow: Workflow): Promise<WorkflowItem> =>
  (await send(`/${encodeURIComponent(workflow.name)}`, "PUT", workflow)).json();
export const adminSwitchWorkflow = async (name: string, on: boolean): Promise<WorkflowItem> =>
  (await send(`/${encodeURIComponent(name)}/${on ? "enable" : "disable"}`, "POST")).json();
export const adminRunWorkflow = async (name: string): Promise<WorkflowItem> =>
  (await send(`/${encodeURIComponent(name)}/run`, "POST")).json();
export const adminDeleteWorkflow = (name: string) => send(`/${encodeURIComponent(name)}`, "DELETE");

/** Common schedules, so a rule need not be written from nothing. */
export const SCHEDULE_PRESETS: { label: string; rule: string }[] = [
  { label: "Mondays 08:00", rule: "0 8 * * mon" },
  { label: "Every day 07:00", rule: "0 7 * * *" },
  { label: "Nightly 02:00", rule: "0 2 * * *" },
  { label: "1st of the month 09:00", rule: "0 9 1 * *" },
];

export const MISSED_OPTIONS: { value: MissedPolicy; label: string }[] = [
  { value: "skip", label: "Skip" },
  { value: "run_once", label: "Run once" },
  { value: "run_all", label: "Run all" },
];

export const OVERLAP_OPTIONS: { value: OverlapPolicy; label: string }[] = [
  { value: "skip", label: "Skip" },
  { value: "queue_one", label: "Queue one" },
  { value: "cancel_old", label: "Stop the old" },
];

/** What a new workflow starts as: off until the owner turns it on, one step to fill in. */
export function blankWorkflow(zone = "UTC"): Workflow {
  return {
    name: "",
    description: "",
    trigger: { kind: "schedule", rule: "0 8 * * mon", zone },
    steps: [{ kind: "agent", id: "step-1", agent: null, prompt: "" }],
    missed: "run_once",
    overlap: "skip",
    limits: {},
  };
}

/** The trigger in a few words, for a card. */
export function triggerWords(trigger: WorkflowTrigger): string {
  switch (trigger.kind) {
    case "manual":
      return "When you press Run";
    case "schedule": {
      const preset = SCHEDULE_PRESETS.find((p) => p.rule === trigger.rule);
      return `${preset ? preset.label : trigger.rule} · ${trigger.zone}`;
    }
    case "event":
      return trigger.events.map(eventWords).join(" or ");
    case "idle":
      return `A draft untouched for ${trigger.days} ${trigger.days === 1 ? "day" : "days"}`;
    case "state":
      return `When ${trigger.check} crosses its line`;
    case "chained":
      return `When ${trigger.after} finishes`;
  }
}

export function eventWords(kind: string): string {
  if (kind === "post.published") return "A post is published";
  if (kind === "comment.created") return "A comment arrives";
  return kind;
}

const SLOT_WORDS: Record<SlotState, string> = {
  due: "Due",
  waiting: "Waiting",
  running: "Running",
  done: "Done",
  failed: "Failed",
  skipped: "Skipped",
  missed: "Missed",
  stopped: "Stopped",
};

export const slotWords = (state: SlotState): string => SLOT_WORDS[state];

/** A step id not yet used, in the form the server accepts (`step-2`). */
export function nextStepId(steps: WorkflowStep[]): string {
  const used = new Set(steps.map((step) => step.id));
  for (let n = steps.length + 1; ; n++) {
    if (!used.has(`step-${n}`)) return `step-${n}`;
  }
}

/** Dollars as typed (`0.40`) to the millionths the server counts; an empty or non-positive field means no limit. */
export function dollarsToMicros(text: string): number | null {
  const dollars = Number.parseFloat(text);
  return Number.isFinite(dollars) && dollars > 0 ? Math.round(dollars * 1_000_000) : null;
}

export function microsToDollars(micros: number | null | undefined): string {
  return micros ? String(micros / 1_000_000) : "";
}

/** What a run cost, in cents with one decimal ("3.8 ¢"), or a dash when it cost nothing. */
export function costWords(micros: number): string {
  return micros > 0 ? `${(micros / 10_000).toFixed(1)} ¢` : "—";
}

/** The name a workflow may have, from what the owner typed: lowercase words joined by hyphens. */
export function nameFrom(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/** One line for a step the editor has no fields for. */
export function stepSummary(step: WorkflowStep): string {
  switch (step.kind) {
    case "agent":
      return "Ask the assistant";
    case "notify":
      return "Tell me";
    case "check":
      return `Check ${step.check}`;
    case "wait":
      return `Wait ${step.minutes >= 60 && step.minutes % 60 === 0 ? `${step.minutes / 60} h` : `${step.minutes} min`}`;
    case "branch":
      return `If ${predicateWords(step.when)}: ${step.then.length} step${step.then.length === 1 ? "" : "s"}, otherwise ${step.otherwise.length}`;
    case "map":
      return `For each of up to ${step.max} items from ${step.over}: ${stepSummary(step.body).toLowerCase()}`;
    case "retry":
      return `Try up to ${step.attempts} times: ${stepSummary(step.body).toLowerCase()}`;
    case "prepare":
      return `Prepare the ${step.dialog} dialog for you to press`;
  }
}

const OPS = { eq: "=", ne: "≠", gt: ">", gte: "≥", lt: "<", lte: "≤" } as const;

export function predicateWords(predicate: Predicate): string {
  if (predicate.kind === "compare") return `${predicate.fact} ${OPS[predicate.op]} ${predicate.value}`;
  return `(${predicate.of.map(predicateWords).join(predicate.kind === "all" ? " and " : " or ")})`;
}

/** A name for a copy of a starter that no saved workflow already has (`weekly-review`, then `weekly-review-2`). */
export function freeName(base: string, taken: string[]): string {
  if (!taken.includes(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base.slice(0, 44)}-${n}`;
    if (!taken.includes(candidate)) return candidate;
  }
}

/** What the editor opens with for a starter: its own copy, under a free name, on the owner's clock. */
export function startFrom(starter: Starter, zone: string, taken: string[]): Workflow {
  const workflow: Workflow = structuredClone(starter.workflow);
  workflow.name = freeName(workflow.name, taken);
  if (workflow.trigger.kind === "schedule") workflow.trigger = { ...workflow.trigger, zone };
  return workflow;
}

/** A cost for a sentence: "about 4 ¢", or "under 1 ¢" for a very small one. */
export function aboutWords(micros: number): string {
  if (micros <= 0) return "nothing";
  const cents = micros / 10_000;
  return cents < 1 ? "under 1 ¢" : `about ${Math.round(cents)} ¢`;
}
