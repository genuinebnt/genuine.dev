import { describe, expect, it } from "vitest";
import type { EditAnswer } from "./editWithAi";
import { BULK_IDLE, bulkReducer, callsLine, changedRows, isRunning, pendingSaves, rowKey, saveLabel, type BulkEvent, type BulkItem } from "./bulkEditState";

const items: BulkItem[] = [
  { id: "rust", label: "rust", values: { description: "The best language ever." } },
  { id: "atomics", label: "atomics", values: { description: "" } },
  { id: "perf", label: "perf", values: { description: "Speed." } },
];

const answer = (field: string, before: string, after: string | null): EditAnswer => ({
  kind: "topic",
  proposals: after === null ? [] : [{ field, label: field, before, after }],
  unchanged: after === null ? [field] : [],
  rejected: [],
  attempts: 1,
  model: "haiku",
});

const run = (events: BulkEvent[]) => events.reduce(bulkReducer, BULK_IDLE);
const started: BulkEvent[] = [{ type: "typed", instruction: "one plain sentence" }, { type: "started", ids: ["rust", "atomics", "perf"] }];
const answered: BulkEvent[] = [
  { type: "answered", id: "rust", answer: answer("description", "The best language ever.", "Posts about writing Rust.") },
  { type: "answered", id: "atomics", answer: answer("description", "", "Lock-free building blocks.") },
  { type: "answered", id: "perf", answer: answer("description", "Speed.", null) },
];

describe("many at once", () => {
  it("keeps running while any row waits for its call", () => {
    const state = run([...started, { type: "asking", id: "rust" }, answered[0]]);
    expect(isRunning(state)).toBe(true);
    expect(isRunning(run([...started, ...answered]))).toBe(false);
  });

  it("lists only the fields that changed, one entry each, pending", () => {
    const rows = changedRows(run([...started, ...answered]), items);
    expect(rows.map((row) => [row.id, row.decision])).toEqual([["rust", "pending"], ["atomics", "pending"]]);
  });

  it("a row whose call failed has no diff and does not stop the others", () => {
    const state = run([...started, answered[0], { type: "failed", id: "atomics", message: "The assistant didn’t answer." }, answered[2]]);
    expect(changedRows(state, items).map((row) => row.id)).toEqual(["rust"]);
    expect(state.runs.atomics).toEqual({ status: "failed", message: "The assistant didn’t answer." });
  });

  it("saves every field not skipped: partial acceptance", () => {
    const state = run([...started, ...answered, { type: "decided", key: rowKey("atomics", "description"), decision: "skipped" }]);
    const { saves } = pendingSaves(state, items);
    expect(saves).toEqual([{ id: "rust", changes: { description: "Posts about writing Rust." } }]);
  });

  it("an accepted field and a pending one are both saved", () => {
    const state = run([...started, ...answered, { type: "decided", key: rowKey("rust", "description"), decision: "accepted" }]);
    expect(pendingSaves(state, items).saves.map((save) => save.id)).toEqual(["rust", "atomics"]);
  });

  it("leaves out a field the list no longer holds as it was, and counts it", () => {
    const state = run([...started, ...answered]);
    const moved = items.map((item) => (item.id === "rust" ? { ...item, values: { description: "Edited elsewhere." } } : item));
    const result = pendingSaves(state, moved);
    expect(result.saves.map((save) => save.id)).toEqual(["atomics"]);
    expect(result.stale).toBe(1);
  });

  it("asking again clears the earlier answers and decisions", () => {
    const state = run([...started, ...answered, { type: "decided", key: rowKey("rust", "description"), decision: "skipped" }, { type: "started", ids: ["rust"] }]);
    expect(Object.keys(state.runs)).toEqual(["rust"]);
    expect(state.decisions).toEqual({});
  });

  it("says what Accept will do and what the calls cost", () => {
    expect(saveLabel(2)).toBe("Accept 2, save");
    expect(saveLabel(2, true)).toBe("Accept 2");
    expect(callsLine(3, "haiku")).toBe("3 calls · haiku");
    expect(callsLine(1, null)).toBe("1 call");
  });

  it("a failed save keeps the answers so it can be pressed again", () => {
    const state = run([...started, ...answered, { type: "saving" }, { type: "saveFailed", message: "Couldn't save" }]);
    expect(state.save).toEqual({ phase: "failed", message: "Couldn't save" });
    expect(changedRows(state, items)).toHaveLength(2);
  });
});
