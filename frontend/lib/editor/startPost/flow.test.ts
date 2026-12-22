import { describe, expect, it } from "vitest";
import { currentSection, flowReducer, INITIAL_FLOW, liveFacts, mixChoices, parseFlow, stepStatuses, type FlowAction, type FlowState } from "./flow";

const run = (actions: FlowAction[], from: FlowState = INITIAL_FLOW): FlowState => actions.reduce(flowReducer, from);
const fact = (id: string, quote: string) => ({ id, class: "log", text: quote, source: "m1", quote, line: 1 });

describe("the start-a-post flow", () => {
  it("moves through the strip one step at a time and shows skipped steps as skipped, not done", () => {
    const state = run([{ type: "begin" }, { type: "chooseKind", kind: "post-mortem" }, { type: "next" }, { type: "skip" }]);
    expect(state.step).toBe("material");
    expect(stepStatuses(state)).toEqual({ kind: "done", promise: "skipped", material: "on", outline: "todo", draft: "todo" });
  });

  it("goes back a step without losing what was given", () => {
    const state = run([{ type: "setPromise", promise: "fix the leak" }, { type: "next" }, { type: "next" }, { type: "back" }]);
    expect(state.step).toBe("promise");
    expect(state.promise).toBe("fix the leak");
  });

  it("keeps each interview answer as a piece with its question, and a skipped question as no piece", () => {
    const state = run([{ type: "askQuestion", question: "What broke?" }, { type: "answer", text: "The reclaimer." }, { type: "askQuestion", question: "Why?" }, { type: "skipQuestion" }, { type: "askQuestion", question: "Then?" }, { type: "laterQuestion" }]);
    expect(state.pieces).toEqual([{ id: "a1", question: "What broke?", text: "The reclaimer." }]);
    expect(state.turns.map((turn) => [turn.answer, turn.later])).toEqual([["The reclaimer.", false], [null, false], [null, true]]);
  });

  it("keeps a struck fact struck when the facts are found again", () => {
    const a = fact("f1", "one");
    const struck = run([{ type: "factsLoaded", pieces: [], facts: [a, fact("f2", "two")], gaps: [] }, { type: "strike", key: "m1:one" }]);
    expect(liveFacts(struck).map((each) => each.id)).toEqual(["f2"]);
    const again = flowReducer(struck, { type: "factsLoaded", pieces: [], facts: [fact("f1", "two"), fact("f2", "one")], gaps: [] });
    expect(liveFacts(again).map((each) => each.quote)).toEqual(["two"]);
    expect(liveFacts(flowReducer(again, { type: "restore", key: "m1:one" }))).toHaveLength(2);
  });

  it("drafts sections in order: a proposal waits for Accept, Skip passes over a section, and the flow ends when none is left", () => {
    const sections = [{ title: "A", factIds: [] }, { title: "B", factIds: [] }, { title: "C", factIds: [] }];
    const value = { markdown: "## A", sources: [], todos: [], refused: [] };
    let state = run([{ type: "useOutline", sections }]);
    expect(state.step).toBe("draft");
    expect(currentSection(state)).toBe(0);
    state = run([{ type: "proposed", index: 0, value }], state);
    expect(currentSection(state)).toBe(0);
    state = run([{ type: "accept" }], state);
    expect(state.sectionStates).toEqual(["accepted", "todo", "todo"]);
    state = run([{ type: "skipSection" }], state);
    expect(currentSection(state)).toBe(2);
    state = run([{ type: "proposed", index: 2, value }, { type: "discardProposal" }], state);
    expect(state.sectionStates[2]).toBe("todo");
    state = run([{ type: "skipSection" }], state);
    expect(currentSection(state)).toBeNull();
  });

  it("survives a reload: the stored state is read back, and a damaged one falls back to the start", () => {
    const state = run([{ type: "begin" }, { type: "chooseKind", kind: "benchmark" }, { type: "setPromise", promise: "rerun it" }, { type: "next" }]);
    expect(parseFlow(JSON.stringify(state))).toEqual(state);
    expect(parseFlow("{not json")).toEqual(INITIAL_FLOW);
    expect(parseFlow(JSON.stringify({ v: 2 }))).toEqual(INITIAL_FLOW);
    expect(parseFlow(JSON.stringify({ v: 1, step: "nonsense", kind: "novel", skipped: ["kind", "bogus"] })).kind).toBeNull();
    expect(parseFlow(JSON.stringify({ v: 1, step: "nonsense" })).step).toBe("kind");
  });

  it("leaving keeps everything given, and starting over clears it", () => {
    const state = run([{ type: "begin" }, { type: "setPromise", promise: "x" }, { type: "leave" }]);
    expect(state.active).toBe(false);
    expect(state.promise).toBe("x");
    expect(run([{ type: "reset" }], state)).toEqual({ ...INITIAL_FLOW, active: true });
  });

  it("keeps research notes per source, replaces one read again and drops one on request", () => {
    const note = { id: "s1", label: "Paper", notes: { claims: [], definitions: [], quotes: [], open_questions: [], dropped: 0 }, reference: null, removed: 0 };
    let state = flowReducer(INITIAL_FLOW, { type: "sourceRead", note });
    state = flowReducer(state, { type: "sourceRead", note: { ...note, label: "Paper, again" } });
    expect(state.sources).toHaveLength(1);
    expect(state.sources[0].label).toBe("Paper, again");
    expect(flowReducer(state, { type: "sourceDropped", id: "s1" }).sources).toEqual([]);
    expect(parseFlow(JSON.stringify(state)).sources).toHaveLength(1);
  });

  const shapes = [
    { name: "Problem first", leavesOut: "", sections: [{ title: "Cause", factIds: ["f1"] }, { title: "Differently", factIds: [] }] },
    { name: "Story", leavesOut: "", sections: [{ title: "Tuesday", factIds: ["f2"] }, { title: "Cause", factIds: ["f3", "f1"] }] },
  ];

  it("shows new shapes on the outline step, from the material step and when another set is asked for there", () => {
    const first = run([{ type: "goto", step: "material" }, { type: "shapesLoaded", shapes }]);
    expect(first.step).toBe("outline");
    expect(run([{ type: "shapesLoaded", shapes }], first).step).toBe("outline");
  });

  it("mixes sections from several shapes in the order picked, each title once and with the facts of every shape that had it", () => {
    expect(mixChoices(shapes)).toEqual([{ title: "Cause", factIds: ["f1", "f3"] }, { title: "Differently", factIds: [] }, { title: "Tuesday", factIds: ["f2"] }]);
    let state = run([{ type: "shapesLoaded", shapes }, { type: "setMixing", on: true }, { type: "toggleMix", title: "Tuesday" }, { type: "toggleMix", title: "Cause" }]);
    expect(state.mix?.map((section) => section.title)).toEqual(["Tuesday", "Cause"]);
    expect(parseFlow(JSON.stringify(state)).mix).toEqual(state.mix);
    state = run([{ type: "toggleMix", title: "Tuesday" }], state);
    expect(state.mix?.map((section) => section.title)).toEqual(["Cause"]);
    expect(run([{ type: "shapesLoaded", shapes }], state).mix).toBeNull();
  });
});
