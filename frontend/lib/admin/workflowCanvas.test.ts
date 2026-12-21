import { describe, expect, it } from "vitest";
import { changeList, layout, locate, replaceStep } from "./workflowCanvas";
import type { CheckView, WorkflowStep } from "./workflows";

const agent = (id: string): WorkflowStep => ({ kind: "agent", id, agent: null, prompt: `ask ${id}` });
const notify = (id: string): WorkflowStep => ({ kind: "notify", id, title: id, body: "", href: null });
const stale: CheckView = { name: "stale-drafts", facts: ["count"], args: [], lists_items: true };
const check: WorkflowStep = { kind: "check", id: "look", check: "stale-drafts", args: {} };
const branch = (then: WorkflowStep[], otherwise: WorkflowStep[]): WorkflowStep => ({
  kind: "branch",
  id: "if",
  when: { kind: "compare", fact: "look.count", op: "gt", value: 0 },
  then,
  otherwise,
});

describe("layout", () => {
  it("puts a plain sequence in one row, joined in order", () => {
    const canvas = layout([agent("a"), notify("b"), agent("c")]);
    expect(canvas.nodes.map((node) => [node.id, node.col, node.row])).toEqual([["a", 0, 0], ["b", 1, 0], ["c", 2, 0]]);
    expect(canvas.edges.map((edge) => `${edge.from}>${edge.to}`)).toEqual(["a>b", "b>c"]);
    expect([canvas.columns, canvas.rows]).toEqual([3, 1]);
  });

  it("stacks the two ways of a branch and joins both to the step after it", () => {
    const canvas = layout([check, branch([agent("a"), agent("a2")], [notify("n")]), notify("end")]);
    const at = (id: string) => canvas.nodes.find((node) => node.id === id);

    expect([at("a")?.col, at("a")?.row]).toEqual([2, 0]);
    expect([at("n")?.col, at("n")?.row]).toEqual([2, 1]);
    expect([at("end")?.col, at("end")?.row]).toEqual([4, 0]);
    expect(canvas.edges).toContainEqual({ from: "if", to: "a", label: "yes" });
    expect(canvas.edges).toContainEqual({ from: "if", to: "n", label: "no" });
    expect(canvas.edges.filter((edge) => edge.to === "end").map((edge) => edge.from).sort()).toEqual(["a2", "n"]);
    expect([canvas.columns, canvas.rows]).toEqual([5, 2]);
  });

  it("draws an empty way of a branch as a box of its own so the line still has somewhere to go", () => {
    const canvas = layout([branch([agent("a")], [])]);
    expect(canvas.nodes).toContainEqual({ id: "if:no", kind: "empty", col: 1, row: 1 });
    expect(canvas.edges).toContainEqual({ from: "if", to: "if:no", label: "no" });
  });

  it("puts what a map or a retry repeats right after it", () => {
    const map: WorkflowStep = { kind: "map", id: "each", over: "look", max: 3, body: agent("one") };
    const canvas = layout([map, notify("end")]);
    expect(canvas.edges).toContainEqual({ from: "each", to: "one", label: "each" });
    expect(canvas.nodes.find((node) => node.id === "end")?.col).toBe(2);
  });
});

describe("locate", () => {
  const steps = [check, branch([agent("a")], [notify("n")])];

  it("gives a step in an arm the arm's place and what the steps before the branch found", () => {
    const found = locate(steps, "a", [stale]);
    expect(found?.place).toBe("arm");
    expect(found?.offered.facts).toEqual(["look.count"]);
    expect(found?.index).toBe(0);
  });

  it("gives the step inside a map no list of its own", () => {
    const map: WorkflowStep = { kind: "map", id: "each", over: "look", max: 3, body: agent("one") };
    const found = locate([check, map], "one", [stale]);
    expect(found?.place).toBe("map");
    expect(found?.siblings).toBeNull();
  });

  it("finds nothing for an id that is not there", () => {
    expect(locate(steps, "nope", [stale])).toBeNull();
  });
});

describe("editing the tree", () => {
  it("replaces a step wherever it stands, and only that one", () => {
    const next = replaceStep([agent("first"), branch([agent("a")], [notify("n")])], "a", agent("changed"));
    expect(next[0].id).toBe("first");
    expect(next[1].kind === "branch" && next[1].then.map((step) => step.id)).toEqual(["changed"]);
    expect(next[1].kind === "branch" && next[1].otherwise.map((step) => step.id)).toEqual(["n"]);
  });

  it("changes the list that holds a step, an arm included", () => {
    const next = changeList([branch([agent("a"), agent("b")], [])], "b", (list) => list.filter((step) => step.id !== "b"));
    expect(next[0].kind === "branch" && next[0].then.map((step) => step.id)).toEqual(["a"]);
  });
});
