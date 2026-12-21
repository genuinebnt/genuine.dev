import { formatDateTime, getTimeSettings } from "../dates";
import { authed } from "./client";

/** Wire shapes of `/api/admin/agent/workflows` (backend `api/agent_workflows.rs`, crate `agent-workflow`). */
export type WorkflowTrigger =
  | { kind: "manual" }
  | { kind: "schedule"; rule: string; zone: string }
  | { kind: "event"; events: string[] }
  | { kind: "idle"; days: number }
  | { kind: "state"; check: string; args?: Record<string, number>; when: Predicate }
  | { kind: "chained"; after: string }
  | { kind: "inbound" };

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

export type SlotState = "due" | "waiting" | "running" | "sleeping" | "done" | "failed" | "skipped" | "missed" | "stopped";

export interface WorkflowSlot {
  id: string;
  trigger: "schedule" | "event" | "manual" | "idle" | "state" | "chained" | "inbound";
  due_at: string;
  version: number;
  state: SlotState;
  note: string | null;
  thread_id: string | null;
  cost_micros: number;
  started_at: string | null;
  ended_at: string | null;
}

/** What the owner's pause, quiet hours and background share say about all workflows together. */
export interface QuietHours {
  from: string;
  to: string;
  zone: string;
}
export interface WorkflowSwitches {
  paused: boolean;
  quiet: QuietHours | null;
  background_share_percent: number;
}

/** A question a check step or a state trigger may ask. */
export interface CheckView {
  name: string;
  facts: string[];
  args: { name: string; default: number }[];
  lists_items: boolean;
}

export interface InboundInfo {
  has_token: boolean;
  last_used_at: string | null;
  address: string;
}

/** One difference between two versions, as the server words it. */
export type Change =
  | { change: "added"; what: string; after: string }
  | { change: "removed"; what: string; before: string }
  | { change: "changed"; what: string; before: string; after: string };

export interface WorkflowVersion {
  version: number;
  hash: string;
  created_at: string;
  current: boolean;
  changes: Change[];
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
  inbound: InboundInfo | null;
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
  switches: WorkflowSwitches;
  checks: CheckView[];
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
/** When the switched-on schedules fire between two moments, for the Calendar's ghost items. */
export const adminWorkflowRuns = async (from: Date, to: Date): Promise<{ name: string; at: string }[]> =>
  (await authed(`${BASE}/runs?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`)).json();
export const adminWorkflowSwitches = async (switches: WorkflowSwitches): Promise<WorkflowSwitches> =>
  (await send("/switches", "PUT", switches)).json();
export const adminWorkflowVersions = async (name: string): Promise<WorkflowVersion[]> =>
  (await authed(`${BASE}/${encodeURIComponent(name)}/versions`)).json();
export const adminCompareVersions = async (name: string, from: number, to: number): Promise<Change[]> =>
  (await authed(`${BASE}/${encodeURIComponent(name)}/diff?from=${from}&to=${to}`)).json();
export const adminRestoreVersion = async (name: string, version: number): Promise<WorkflowItem> =>
  (await send(`/${encodeURIComponent(name)}/versions/${version}/restore`, "POST")).json();
export const adminMakeToken = async (name: string): Promise<{ token: string; address: string }> =>
  (await send(`/${encodeURIComponent(name)}/token`, "POST")).json();
export const adminRevokeToken = (name: string) => send(`/${encodeURIComponent(name)}/token`, "DELETE");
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
    case "inbound":
      return "When your own tool calls it";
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
  sleeping: "Asleep until its time",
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
      return `Wait ${minutesWords(step.minutes)}`;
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

export type StepKind = WorkflowStep["kind"];

/** The kinds of step the editor can add, in the words it shows. */
export const STEP_KINDS: { value: StepKind; label: string; help: string }[] = [
  { value: "agent", label: "Ask the assistant", help: "Asks it a question; what it answers is {{previous}} for the next step." },
  { value: "notify", label: "Tell me", help: "Puts a notice in front of you." },
  { value: "check", label: "Check", help: "Asks the site a fixed question. No model, no cost." },
  { value: "branch", label: "If", help: "Takes one of two ways on a number a check found." },
  { value: "map", label: "For each", help: "Does one step for each item a check found, up to a cap." },
  { value: "wait", label: "Wait", help: "Stores the run and carries on later." },
  { value: "retry", label: "Try again", help: "Repeats a step that failed because the provider was busy." },
  { value: "prepare", label: "Prepare", help: "Fills in the schedule or publish dialog; the last press is yours." },
];

/** The most steps in a list, as the server limits them. */
export const MAX_STEPS = 8;
/** The most items a map may take, and tries a retry may make. */
export const MAX_MAP_ITEMS = 20;
export const MAX_TRIES = 3;
export const MAX_WAIT_MINUTES = 7 * 24 * 60;

/** Every id used in a list of steps, the steps inside branches, maps and retries included. */
export function stepIds(steps: WorkflowStep[]): string[] {
  return steps.flatMap((step) => [step.id, ...stepIds(innerSteps(step))]);
}

/** The steps a step holds. */
export function innerSteps(step: WorkflowStep): WorkflowStep[] {
  if (step.kind === "branch") return [...step.then, ...step.otherwise];
  if (step.kind === "map" || step.kind === "retry") return [step.body];
  return [];
}

/** An id no step in `steps` uses, in the form the server accepts (`step-2`). */
export function freshId(steps: WorkflowStep[]): string {
  const used = new Set(stepIds(steps));
  for (let n = used.size + 1; ; n++) {
    if (!used.has(`step-${n}`)) return `step-${n}`;
  }
}

/** A new step of `kind`, with sensible first values, for the editor to fill in. `all` is every step of the workflow so far. */
export function newStep(kind: StepKind, all: WorkflowStep[], checks: CheckView[]): WorkflowStep {
  const id = freshId(all);
  switch (kind) {
    case "agent":
      return { kind, id, agent: null, prompt: "" };
    case "notify":
      return { kind, id, title: "", body: "{{previous}}", href: "/admin/assistant" };
    case "check":
      return { kind, id, check: checks[0]?.name ?? "", args: {} };
    case "wait":
      return { kind, id, minutes: 60 };
    case "branch":
      return { kind, id, when: { kind: "compare", fact: "", op: "gt", value: 0 }, then: [], otherwise: [] };
    case "map":
      return { kind, id, over: "", max: 5, body: { kind: "agent", id: `${id}-each`, agent: null, prompt: "Look at {{item}}." } };
    case "retry":
      return { kind, id, attempts: 2, backoff_seconds: 20, body: { kind: "agent", id: `${id}-try`, agent: null, prompt: "" } };
    case "prepare":
      return { kind, id, dialog: "schedule", document: { from: "event" } };
  }
}

/** What a check step offers the steps after it: the facts it finds (`id.fact`) and, for a check that lists documents, its id. */
export interface Offered {
  facts: string[];
  lists: string[];
}

/** The facts and lists steps before `before` (counted among the siblings) offer, including those of the steps `earlier` already passed. */
export function offeredBy(steps: WorkflowStep[], before: number, checks: CheckView[], earlier: Offered = { facts: [], lists: [] }): Offered {
  const found: Offered = { facts: [...earlier.facts], lists: [...earlier.lists] };
  for (const step of steps.slice(0, before)) {
    // A check wrapped in a retry still finds its facts, under its own id.
    const looked = step.kind === "retry" ? step.body : step;
    if (looked.kind !== "check") continue;
    const check = checks.find((candidate) => candidate.name === looked.check);
    if (!check) continue;
    found.facts.push(...check.facts.map((fact) => `${looked.id}.${fact}`));
    if (check.lists_items) found.lists.push(looked.id);
  }
  return found;
}

export const COMPARE_OPS: { value: Extract<Predicate, { kind: "compare" }>["op"]; label: string }[] = [
  { value: "gt", label: "is more than" },
  { value: "gte", label: "is at least" },
  { value: "eq", label: "is" },
  { value: "ne", label: "is not" },
  { value: "lte", label: "is at most" },
  { value: "lt", label: "is less than" },
];

/** The parts of a question, for the editor's rows: one comparison, or several joined by all or any. */
export function conditionsOf(predicate: Predicate): { joiner: "all" | "any"; rows: Extract<Predicate, { kind: "compare" }>[] } {
  if (predicate.kind === "compare") return { joiner: "all", rows: [predicate] };
  const rows = predicate.of.filter((part): part is Extract<Predicate, { kind: "compare" }> => part.kind === "compare");
  return { joiner: predicate.kind, rows };
}

/** The question the editor's rows say. One row is a plain comparison. */
export function predicateFrom(joiner: "all" | "any", rows: Extract<Predicate, { kind: "compare" }>[]): Predicate {
  return rows.length === 1 ? rows[0] : { kind: joiner, of: rows };
}

/** True when the question has more than comparisons joined once, which the rows cannot show without losing the shape. */
export function predicateIsFlat(predicate: Predicate): boolean {
  return predicate.kind === "compare" || predicate.of.every((part) => part.kind === "compare");
}

/** Minutes as a short phrase: "90 min", "2 h", "1 day". */
export function minutesWords(minutes: number): string {
  if (minutes % 1440 === 0) return `${minutes / 1440} ${minutes === 1440 ? "day" : "days"}`;
  if (minutes % 60 === 0) return `${minutes / 60} h`;
  return `${minutes} min`;
}

/** The start and end of quiet hours as the server writes them, for a switch's label. */
export function quietWords(quiet: QuietHours | null): string {
  return quiet ? `${quiet.from} – ${quiet.to}` : "Off";
}

/** The step's kind in the words its card header shows. */
export function kindWords(kind: StepKind): string {
  return STEP_KINDS.find((candidate) => candidate.value === kind)?.label ?? kind;
}

/** The kinds a step may be where it stands: inside a branch, a map or a retry the server allows fewer. */
export type Place = "top" | "arm" | "map" | "retry";

export const KINDS_AT: Record<Place, StepKind[]> = {
  top: ["agent", "notify", "check", "branch", "map", "wait", "retry", "prepare"],
  arm: ["agent", "notify", "wait", "prepare"],
  map: ["agent", "notify", "prepare"],
  retry: ["agent", "check"],
};

/** The most steps in one arm of a branch. */
export const MAX_ARM_STEPS = 4;

/** The browser's own time zone, for a new schedule. */
export function browserZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Every time zone the browser knows, with `current` and UTC always among them. */
export function zoneOptions(current: string): { value: string; label: string }[] {
  let names: string[] = [];
  try {
    names = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  } catch {
    names = [];
  }
  return [...new Set(["UTC", ...names, current])].sort().map((name) => ({ value: name, label: name }));
}

/** A moment as the owner reads it. A routine's own zone is the one its rule means, so it overrides the site's choice. */
export function whenWords(text: string, zone?: string): string {
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  const settings = zone ? { ...getTimeSettings(), time_zone: zone } : undefined;
  return formatDateTime(date, { weekday: "short", local: true, settings });
}

export const TRIGGER_KINDS: { value: WorkflowTrigger["kind"]; label: string }[] = [
  { value: "manual", label: "Manual" },
  { value: "schedule", label: "Schedule" },
  { value: "event", label: "Event" },
  { value: "idle", label: "Idle" },
  { value: "state", label: "State" },
  { value: "chained", label: "Chained" },
  { value: "inbound", label: "Inbound" },
];

/** A trigger of `kind` with first values the server accepts, for the editor to fill in. */
export function newTrigger(kind: WorkflowTrigger["kind"], list: Pick<WorkflowList, "events" | "checks" | "workflows">, self: string): WorkflowTrigger {
  switch (kind) {
    case "manual":
    case "inbound":
      return { kind };
    case "schedule":
      return { kind, rule: "0 8 * * mon", zone: browserZone() };
    case "event":
      return { kind, events: [list.events[0] ?? "post.published"] };
    case "idle":
      return { kind, days: 14 };
    case "state": {
      const check = list.checks[0];
      return { kind, check: check?.name ?? "", args: {}, when: { kind: "compare", fact: check?.facts[0] ?? "", op: "gt", value: 0 } };
    }
    case "chained":
      return { kind, after: list.workflows.find((item) => item.name !== self)?.name ?? "" };
  }
}
