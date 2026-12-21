import type { EditAnswer, FieldProposal, FormValues } from "./editWithAi";

/** One changed field in the answer, with the owner's tick. */
export interface DiffRow extends FieldProposal {
  ticked: boolean;
}

/** What was written into the form, so Undo can put it back. */
export interface AppliedField {
  field: string;
  before: string;
  after: string;
}

export type EditState =
  | { phase: "idle"; instruction: string; note: string | null }
  | { phase: "asking"; instruction: string }
  | { phase: "failed"; instruction: string; message: string }
  | { phase: "answered"; instruction: string; rows: DiffRow[]; unchanged: string[]; rejected: EditAnswer["rejected"]; note: string | null }
  | { phase: "applied"; instruction: string; rows: DiffRow[]; unchanged: string[]; rejected: EditAnswer["rejected"]; applied: AppliedField[]; note: string | null };

export const IDLE: EditState = { phase: "idle", instruction: "", note: null };

export type EditEvent =
  | { type: "typed"; instruction: string }
  | { type: "asked" }
  | { type: "answered"; answer: EditAnswer }
  | { type: "failed"; message: string }
  | { type: "ticked"; field: string }
  | { type: "applied"; applied: AppliedField[]; stale: string[] }
  | { type: "undone"; kept: string[] }
  | { type: "discarded" };

const lastWords = (fields: string[], labels: Record<string, string>) => fields.map((field) => labels[field] ?? field).join(", ");

/**
 * The card's life as a pure reducer: ask, an answer of per-field diffs the owner ticks, Apply (written to the form only),
 * and Undo (puts back what Apply wrote). Discard and a new ask leave nothing behind. Writing to the form happens in the
 * hook, which tells this machine what it wrote.
 */
export function editReducer(state: EditState, event: EditEvent, labels: Record<string, string> = {}): EditState {
  switch (event.type) {
    case "typed":
      // The diffs stay while the next instruction is typed: an applied answer must keep its Undo.
      return state.phase === "asking" ? state : { ...state, instruction: event.instruction };
    case "asked":
      return state.phase === "asking" ? state : { phase: "asking", instruction: state.instruction };
    case "failed":
      return state.phase === "asking" ? { phase: "failed", instruction: state.instruction, message: event.message } : state;
    case "answered": {
      if (state.phase !== "asking") return state;
      const rows = event.answer.proposals.map((proposal) => ({ ...proposal, ticked: true }));
      const note =
        rows.length === 0
          ? event.answer.rejected.length > 0
            ? "Nothing usable came back. Try again or word it differently."
            : "Nothing to change: the fields already say that."
          : null;
      return { phase: "answered", instruction: state.instruction, rows, unchanged: event.answer.unchanged, rejected: event.answer.rejected, note };
    }
    case "ticked":
      return state.phase === "answered"
        ? { ...state, rows: state.rows.map((row) => (row.field === event.field ? { ...row, ticked: !row.ticked } : row)) }
        : state;
    case "applied": {
      if (state.phase !== "answered") return state;
      const note = event.stale.length > 0 ? `${lastWords(event.stale, labels)} changed since you asked, so ${event.stale.length === 1 ? "it was" : "they were"} left alone.` : null;
      return { phase: "applied", instruction: state.instruction, rows: state.rows, unchanged: state.unchanged, rejected: state.rejected, applied: event.applied, note };
    }
    case "undone": {
      if (state.phase !== "applied") return state;
      const note = event.kept.length > 0 ? `${lastWords(event.kept, labels)} was edited after Apply, so it stays as you left it.` : null;
      return { phase: "answered", instruction: state.instruction, rows: state.rows, unchanged: state.unchanged, rejected: state.rejected, note };
    }
    case "discarded":
      return { phase: "idle", instruction: "", note: null };
  }
}

/** The rows the owner left ticked. */
export const tickedRows = (rows: DiffRow[]): DiffRow[] => rows.filter((row) => row.ticked);

/**
 * Which ticked rows can still be written: a field whose value in the form is no longer what the question was asked about
 * has been edited since, and the proposal would overwrite those words.
 */
export function planApply(rows: DiffRow[], current: FormValues): { write: AppliedField[]; stale: string[] } {
  const write: AppliedField[] = [];
  const stale: string[] = [];
  for (const row of tickedRows(rows)) {
    if ((current[row.field] ?? "") === row.before) write.push({ field: row.field, before: row.before, after: row.after });
    else stale.push(row.field);
  }
  return { write, stale };
}

/** What Undo puts back: only fields still holding the words Apply wrote; one the owner edited since is kept. */
export function planUndo(applied: AppliedField[], current: FormValues): { restore: FormValues; kept: string[] } {
  const restore: FormValues = {};
  const kept: string[] = [];
  for (const change of applied) {
    if ((current[change.field] ?? "") === change.after) restore[change.field] = change.before;
    else kept.push(change.field);
  }
  return { restore, kept };
}

/** "Apply 2 to the form", "Apply 1 to the form"; nothing ticked leaves the button off. */
export const applyLabel = (count: number): string => `Apply ${count} to the form`;
