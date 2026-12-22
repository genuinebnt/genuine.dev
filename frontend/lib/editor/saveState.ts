/**
 * Where the open document stands against the server: a small state machine, so the doc bar,
 * the tab's dirty dot, autosave and "leave without saving?" all read one answer.
 *
 * The case it exists for is an edit that lands while a save is in flight. The request carries
 * the document as it was when the save started, so when it succeeds the editor is still
 * ahead of the server: `saving` remembers the edit and the success lands in `dirty`, not
 * `saved`, and autosave runs again.
 */

export type SaveState =
  /** Nothing to save. `at` is when the server last confirmed it, if this session saved. */
  | { kind: "saved"; at: number | null }
  | { kind: "dirty" }
  | { kind: "saving"; editedSince: boolean }
  /** `retry`: the request never got a real answer, so the same save can be sent again; a refusal cannot. */
  | { kind: "failed"; message: string; retry: boolean };

export type SaveEvent =
  | { type: "edited" }
  | { type: "saveStarted" }
  | { type: "saveSucceeded"; at: number }
  | { type: "saveFailed"; message: string; retry?: boolean }
  /** The editor's content was replaced with the server's (a restore, a reload). */
  | { type: "reset" };

export const INITIAL_SAVE_STATE: SaveState = { kind: "saved", at: null };

export function saveReducer(state: SaveState, event: SaveEvent): SaveState {
  switch (event.type) {
    case "edited":
      return state.kind === "saving" ? { kind: "saving", editedSince: true } : { kind: "dirty" };
    case "saveStarted":
      // A second save while one is in flight would race the first; the caller waits.
      return state.kind === "saving" ? state : { kind: "saving", editedSince: false };
    case "saveSucceeded":
      if (state.kind !== "saving") return state;
      return state.editedSince ? { kind: "dirty" } : { kind: "saved", at: event.at };
    case "saveFailed":
      return state.kind === "saving" ? { kind: "failed", message: event.message, retry: event.retry ?? false } : state;
    case "reset":
      return INITIAL_SAVE_STATE;
  }
}

/** Whether the editor holds changes the server doesn't have. */
export function hasUnsavedChanges(state: SaveState): boolean {
  return state.kind === "dirty" || state.kind === "failed" || (state.kind === "saving" && state.editedSince);
}

const RETRY_DELAYS_MS = [3_000, 6_000, 15_000, 30_000, 60_000];

/** How long to wait before sending a failed save again; `attempt` counts the retries already made. */
export function retryDelay(attempt: number): number {
  return RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
}

/** Whether a save that failed with this HTTP status can simply be sent again: the server was busy or down, not refusing. */
export function isRetryableStatus(status: number): boolean {
  return status >= 500 || status === 429 || status === 408;
}

/** The doc bar's words for the state, e.g. "Saved 4 s ago". */
export function describeSaveState(state: SaveState, now: number): string {
  switch (state.kind) {
    case "saved":
      return state.at === null ? "All changes saved" : `Saved ${ago(now - state.at)}`;
    case "dirty":
      return "Unsaved changes";
    case "saving":
      return "Saving…";
    case "failed":
      return "Not saved";
  }
}

export function ago(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.round(minutes / 60)} h ago`;
}
