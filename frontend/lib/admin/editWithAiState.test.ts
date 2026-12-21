import { describe, expect, it } from "vitest";
import type { EditAnswer } from "./editWithAi";
import { IDLE, editReducer, planApply, planUndo, tickedRows, type EditEvent, type EditState } from "./editWithAiState";

const answer: EditAnswer = {
  kind: "series",
  proposals: [
    { field: "description", label: "Description", before: "A long series.", after: "Lock-free in Rust." },
    { field: "name", label: "Name", before: "Lock-free", after: "Lock-free in Rust" },
  ],
  unchanged: ["completion"],
  rejected: [],
  attempts: 1,
  model: "mock",
};

const run = (events: EditEvent[], start: EditState = IDLE) => events.reduce((state, event) => editReducer(state, event), start);

const asked = (instruction = "shorten it") => run([{ type: "typed", instruction }, { type: "asked" }, { type: "answered", answer }]);

describe("the Edit with AI card", () => {
  it("shows every changed field ticked after an answer", () => {
    const state = asked();
    expect(state.phase).toBe("answered");
    if (state.phase !== "answered") return;
    expect(state.rows.map((row) => [row.field, row.ticked])).toEqual([["description", true], ["name", true]]);
    expect(state.unchanged).toEqual(["completion"]);
  });

  it("ignores an answer that arrives when nothing was asked", () => {
    expect(editReducer(IDLE, { type: "answered", answer }).phase).toBe("idle");
  });

  it("goes to failed with the reason when the call fails, and keeps the instruction", () => {
    const state = run([{ type: "typed", instruction: "shorten it" }, { type: "asked" }, { type: "failed", message: "AI is paused" }]);
    expect(state).toEqual({ phase: "failed", instruction: "shorten it", message: "AI is paused" });
  });

  it("an answer with no change says so instead of showing an empty list", () => {
    const state = run([{ type: "typed", instruction: "x" }, { type: "asked" }, { type: "answered", answer: { ...answer, proposals: [], unchanged: ["name"] } }]);
    expect(state.phase === "answered" && state.note).toMatch(/Nothing to change/);
  });

  it("an answer whose every field was rejected says nothing usable came back", () => {
    const state = run([
      { type: "typed", instruction: "x" },
      { type: "asked" },
      { type: "answered", answer: { ...answer, proposals: [], unchanged: [], rejected: [{ field: "name", reason: "is empty" }] } },
    ]);
    expect(state.phase === "answered" && state.note).toMatch(/Nothing usable/);
  });

  it("unticking a field takes it out of what Apply writes", () => {
    const state = run([{ type: "ticked", field: "name" }], asked());
    expect(state.phase === "answered" && tickedRows(state.rows).map((row) => row.field)).toEqual(["description"]);
  });

  it("applying records what was written and keeps the diffs for Undo", () => {
    const state = run([{ type: "applied", applied: [{ field: "description", before: "A long series.", after: "Lock-free in Rust." }], stale: [] }], asked());
    expect(state.phase).toBe("applied");
    expect(state.phase === "applied" && state.applied).toHaveLength(1);
  });

  it("Undo returns to the answer so it can be applied again", () => {
    const state = run(
      [
        { type: "applied", applied: [{ field: "description", before: "A long series.", after: "Lock-free in Rust." }], stale: [] },
        { type: "undone", kept: [] },
      ],
      asked(),
    );
    expect(state.phase).toBe("answered");
  });

  it("discard clears the answer and the instruction", () => {
    expect(run([{ type: "discarded" }], asked())).toEqual(IDLE);
  });

  it("typing a new instruction after an answer keeps the diffs", () => {
    const state = run([{ type: "typed", instruction: "shorter still" }], asked());
    expect(state.phase).toBe("answered");
    expect(state.instruction).toBe("shorter still");
  });

  it("a second ask while one is running does nothing", () => {
    const state = run([{ type: "typed", instruction: "a" }, { type: "asked" }, { type: "typed", instruction: "b" }, { type: "asked" }]);
    expect(state).toEqual({ phase: "asking", instruction: "a" });
  });

  it("says which fields were left alone because they changed since the question", () => {
    const state = run([{ type: "applied", applied: [], stale: ["description"] }], asked());
    expect(state.phase === "applied" && state.note).toMatch(/changed since you asked/);
  });
});

describe("what Apply and Undo write", () => {
  const rows = [
    { field: "description", label: "Description", before: "A long series.", after: "Lock-free in Rust.", ticked: true },
    { field: "name", label: "Name", before: "Lock-free", after: "Lock-free in Rust", ticked: true },
    { field: "completion", label: "When finished", before: "x", after: "y", ticked: false },
  ];

  it("writes only ticked fields", () => {
    const plan = planApply(rows, { description: "A long series.", name: "Lock-free", completion: "x" });
    expect(plan.write.map((change) => change.field)).toEqual(["description", "name"]);
    expect(plan.stale).toEqual([]);
  });

  it("leaves a field the owner edited since the question and reports it", () => {
    const plan = planApply(rows, { description: "A long series.", name: "Lock-free queues" });
    expect(plan.write.map((change) => change.field)).toEqual(["description"]);
    expect(plan.stale).toEqual(["name"]);
  });

  it("undo restores a field that still holds what Apply wrote", () => {
    const applied = [{ field: "description", before: "A long series.", after: "Lock-free in Rust." }];
    expect(planUndo(applied, { description: "Lock-free in Rust." })).toEqual({ restore: { description: "A long series." }, kept: [] });
  });

  it("undo keeps words the owner typed after Apply", () => {
    const applied = [{ field: "description", before: "A long series.", after: "Lock-free in Rust." }];
    expect(planUndo(applied, { description: "Lock-free in Rust, fast." })).toEqual({ restore: {}, kept: ["description"] });
  });
});
