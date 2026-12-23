import { plural } from "../plural";
import type { EditAnswer, FieldProposal, FormValues } from "./editWithAi";

/** One selected row of a list: what to call it on the card and its fields as the list holds them now. */
export interface BulkItem {
  id: string;
  label: string;
  values: FormValues;
}

/** The most rows one instruction runs on: one model call each, so the cost stays something the owner chose. */
export const MAX_BULK_ITEMS = 20;
/** Calls in flight at once; the endpoint is rate limited and a provider answers slower under a burst. */
export const BULK_CONCURRENCY = 3;

export type ItemRun =
  | { status: "waiting" }
  | { status: "asking" }
  | { status: "failed"; message: string }
  | { status: "done"; proposals: FieldProposal[]; unchanged: string[]; rejected: EditAnswer["rejected"] };

/** Accept and Skip are per changed field; a row left pending is saved with "Accept N, save". */
export type Decision = "pending" | "accepted" | "skipped";

export type SaveState = { phase: "idle" } | { phase: "saving" } | { phase: "saved"; count: number } | { phase: "failed"; message: string };

export interface BulkState {
  instruction: string;
  /** Empty until the instruction is sent; then one entry per selected row. */
  runs: Record<string, ItemRun>;
  decisions: Record<string, Decision>;
  model: string | null;
  save: SaveState;
}

export const BULK_IDLE: BulkState = { instruction: "", runs: {}, decisions: {}, model: null, save: { phase: "idle" } };

export type BulkEvent =
  | { type: "typed"; instruction: string }
  | { type: "started"; ids: string[] }
  | { type: "asking"; id: string }
  | { type: "answered"; id: string; answer: EditAnswer }
  | { type: "failed"; id: string; message: string }
  | { type: "decided"; key: string; decision: Decision }
  | { type: "saving" }
  | { type: "saved"; count: number }
  | { type: "saveFailed"; message: string }
  | { type: "reset" };

/** The key one changed field of one row goes by in `decisions`. */
export const rowKey = (id: string, field: string): string => `${id}\u0000${field}`;

export function bulkReducer(state: BulkState, event: BulkEvent): BulkState {
  switch (event.type) {
    case "typed":
      return { ...state, instruction: event.instruction };
    case "started":
      return { ...state, runs: Object.fromEntries(event.ids.map((id) => [id, { status: "waiting" } as ItemRun])), decisions: {}, save: { phase: "idle" } };
    case "asking":
      return { ...state, runs: { ...state.runs, [event.id]: { status: "asking" } } };
    case "answered":
      return {
        ...state,
        model: event.answer.model || state.model,
        runs: { ...state.runs, [event.id]: { status: "done", proposals: event.answer.proposals, unchanged: event.answer.unchanged, rejected: event.answer.rejected } },
      };
    case "failed":
      return { ...state, runs: { ...state.runs, [event.id]: { status: "failed", message: event.message } } };
    case "decided":
      return { ...state, decisions: { ...state.decisions, [event.key]: event.decision } };
    case "saving":
      return { ...state, save: { phase: "saving" } };
    case "saved":
      return { ...state, save: { phase: "saved", count: event.count } };
    case "saveFailed":
      return { ...state, save: { phase: "failed", message: event.message } };
    case "reset":
      return BULK_IDLE;
  }
}

/** Whether any row is still waiting for its call. */
export const isRunning = (state: BulkState): boolean => Object.values(state.runs).some((run) => run.status === "waiting" || run.status === "asking");

export interface BulkRow extends FieldProposal {
  id: string;
  /** What the row is called in the list; `label` stays the field's own name. */
  itemLabel: string;
  key: string;
  decision: Decision;
}

/** Every changed field of every answered row, in the order the rows were selected. */
export function changedRows(state: BulkState, items: BulkItem[]): BulkRow[] {
  return items.flatMap((item) => {
    const run = state.runs[item.id];
    if (!run || run.status !== "done") return [];
    return run.proposals.map((proposal) => {
      const key = rowKey(item.id, proposal.field);
      return { ...proposal, id: item.id, itemLabel: item.label, key, decision: state.decisions[key] ?? "pending" };
    });
  });
}

/**
 * What "Accept N, save" writes: every changed field not skipped, grouped by row. A field whose value in the list is no
 * longer the one the question was asked about has been changed since (another tab, a reload) and is left out and counted.
 */
export function pendingSaves(state: BulkState, items: BulkItem[]): { saves: { id: string; changes: FormValues }[]; stale: number } {
  const byId = new Map(items.map((item) => [item.id, item]));
  const grouped = new Map<string, FormValues>();
  let stale = 0;
  for (const row of changedRows(state, items)) {
    if (row.decision === "skipped") continue;
    if ((byId.get(row.id)?.values[row.field] ?? "") !== row.before) {
      stale += 1;
      continue;
    }
    grouped.set(row.id, { ...grouped.get(row.id), [row.field]: row.after });
  }
  return { saves: [...grouped].map(([id, changes]) => ({ id, changes })), stale };
}

/** The footer button: "Accept 2, save"; on a page whose own Save bar keeps the change, "Accept 2". */
export const saveLabel = (count: number, toDraft = false): string => (toDraft ? `Accept ${count}` : `Accept ${count}, save`);

/** "3 calls · mock-model": what the list will spend, said before and after the instruction runs. */
export const callsLine = (calls: number, model: string | null): string => `${plural(calls, "call")}${model ? ` · ${model}` : ""}`;
