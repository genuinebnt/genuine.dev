import { authed } from "./client";

/** Wire shapes of `/api/admin/agent/workflows` (backend `api/agent_workflows.rs`, crate `agent-workflow`). */
export type WorkflowTrigger =
  | { kind: "manual" }
  | { kind: "schedule"; rule: string; zone: string }
  | { kind: "event"; events: string[] };

export type WorkflowStep =
  | { kind: "agent"; id: string; agent?: string | null; prompt: string }
  | { kind: "notify"; id: string; title: string; body: string; href?: string | null };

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

export interface WorkflowList {
  workflows: WorkflowItem[];
  events: string[];
  agents: string[];
}

export interface WorkflowPreview {
  problems: string[];
  next: string[];
}

const BASE = "/api/admin/agent/workflows";
const send = (path: string, method: string, body?: unknown) =>
  authed(`${BASE}${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export const adminWorkflows = async (): Promise<WorkflowList> => (await authed(BASE)).json();
export const adminPreviewWorkflow = async (workflow: Workflow): Promise<WorkflowPreview> =>
  (await send("/preview", "POST", workflow)).json();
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
