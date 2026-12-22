import { describe, expect, it } from "vitest";
import { INITIAL_SAVE_STATE, describeSaveState, hasUnsavedChanges, isRetryableStatus, retryDelay, saveReducer, type SaveEvent, type SaveState } from "./saveState";

const run = (events: SaveEvent[], from: SaveState = INITIAL_SAVE_STATE) => events.reduce(saveReducer, from);

describe("saveReducer", () => {
  it("lands in saved after an edit is saved", () => {
    const state = run([{ type: "edited" }, { type: "saveStarted" }, { type: "saveSucceeded", at: 5 }]);
    expect(state).toEqual({ kind: "saved", at: 5 });
    expect(hasUnsavedChanges(state)).toBe(false);
  });

  it("stays dirty when an edit lands while the save is in flight", () => {
    const state = run([{ type: "edited" }, { type: "saveStarted" }, { type: "edited" }, { type: "saveSucceeded", at: 5 }]);
    expect(state).toEqual({ kind: "dirty" });
  });

  it("keeps the edit unsaved when the save fails", () => {
    const state = run([{ type: "edited" }, { type: "saveStarted" }, { type: "saveFailed", message: "offline" }]);
    expect(state).toEqual({ kind: "failed", message: "offline", retry: false });
    expect(hasUnsavedChanges(state)).toBe(true);
  });

  it("ignores a second save started while one is in flight", () => {
    const saving = run([{ type: "edited" }, { type: "saveStarted" }, { type: "edited" }]);
    expect(saveReducer(saving, { type: "saveStarted" })).toBe(saving);
  });

  it("ignores a stray success outside a save", () => {
    const dirty = run([{ type: "edited" }]);
    expect(saveReducer(dirty, { type: "saveSucceeded", at: 1 })).toBe(dirty);
  });
});

describe("describeSaveState", () => {
  it("says how long ago the save was", () => {
    expect(describeSaveState({ kind: "saved", at: 0 }, 4_000)).toBe("Saved 4 s ago");
    expect(describeSaveState({ kind: "saved", at: 0 }, 180_000)).toBe("Saved 3 min ago");
  });
});

describe("retrying a failed save", () => {
  it("sends again after an outage but not after a refusal", () => {
    expect([500, 503, 429, 408].every(isRetryableStatus)).toBe(true);
    expect([400, 401, 409, 422].some(isRetryableStatus)).toBe(false);
  });

  it("waits longer each time and never stops at a gap over a minute", () => {
    const gaps = [0, 1, 2, 3, 4, 50].map(retryDelay);
    expect(gaps).toEqual([...gaps].sort((a, b) => a - b));
    expect(gaps.at(-1)).toBe(60_000);
  });
});
