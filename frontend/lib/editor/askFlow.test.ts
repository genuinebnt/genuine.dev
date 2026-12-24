import { describe, expect, it, vi } from "vitest";
import { describeEdit } from "./flowEdits";
import { askFlow, flowParts, flowSuggestions, previewProposal, QUESTION_LIMIT, type FlowProposal } from "./askFlow";
import type { DiagramProblem, FlowEdit, FlowEdited, FlowSpec } from "./renderWasm";

const jobs = (): FlowSpec => ({
  direction: "right",
  follow: false,
  title: "How a job runs",
  desc: null,
  nodes: [
    { id: "api", label: "API", tone: "fnc" },
    { id: "queue", label: "Job queue", tone: "acc" },
    { id: "worker", label: "Worker", tone: "vio" },
    { id: "db", label: "Postgres", tone: "grn" },
  ],
  edges: [
    { from: "api", to: "queue", label: "push", dashed: false },
    { from: "queue", to: "worker", label: "take", dashed: false },
    { from: "worker", to: "db", label: null, dashed: false },
  ],
  groups: [],
  steps: [],
});
const edgeIds = (spec: FlowSpec) => spec.edges.map((edge) => `edge-${edge.from}-${edge.to}`);
const partsOf = (spec: FlowSpec) => flowParts(spec, edgeIds(spec));

/** The renderer's rules the lib leans on: an arrow needs both its boxes, and a box is added once. */
function renderer(problems: (spec: FlowSpec) => string[] = () => []) {
  const editFlow = (_block: string, edits: unknown[] = []): { ok: FlowEdited } => {
    const spec = jobs();
    const has = (id: string) => spec.nodes.some((node) => node.id === id);
    const outcomes = (edits as FlowEdit[]).map((edit): FlowEdited["outcomes"][number] => {
      if (edit.do === "add") {
        spec.nodes.push({ id: edit.id, label: edit.label, tone: edit.tone ?? "dim" });
        return { done: [`node-${edit.id}`] };
      }
      if (edit.do === "connect") {
        const missing = [edit.from, edit.to].find((id) => !has(id));
        if (missing) return { refused: `there is no box \`${missing}\`` };
        spec.edges.push({ from: edit.from, to: edit.to, label: edit.label ?? null, dashed: edit.dashed ?? false });
        return { done: [`edge-${edit.from}-${edit.to}`] };
      }
      if (edit.do === "about") spec.desc = edit.text;
      return { done: [] };
    });
    const wide = { svg: "", width: 1, height: 1, nodes: [], edges: edgeIds(spec), problems: problems(spec).map((message): DiagramProblem => ({ severity: "warning", message })) };
    return { ok: { spec, block: `:::flow ${spec.nodes.length} boxes`, outcomes, drawn: { wide, narrow: null } } };
  };
  return { editFlow };
}

const deadLetters = [
  { do: "add", id: "dead", label: "Dead letters", tone: "bad" },
  { do: "connect", from: "worker", to: "dead", label: "after 3 tries", dashed: true },
] satisfies FlowEdit[];

describe("flowSuggestions", () => {
  it("asks what the drawing leaves out, naming the box when none is picked", () => {
    const spec = jobs();
    expect(flowSuggestions(spec, partsOf(spec), null).map((found) => found.ask)).toEqual(["Make it clearer", "What if “Job queue” fills up?", "What if “Worker” crashes?", "Play it step by step"]);
  });
  it("offers to play a drawing only while it has no steps", () => {
    const told = { ...jobs(), steps: [{ parts: ["api"], text: "It starts here." }] };
    expect(flowSuggestions(told, partsOf(told), null).map((found) => found.ask)).not.toContain("Play it step by step");
  });
  it("says “it” for the picked box and gives the reason", () => {
    const spec = jobs();
    expect(flowSuggestions(spec, partsOf(spec), "node-worker")[0]).toEqual({ ask: "What if it crashes?", why: "Nothing in the drawing says", part: "node-worker" });
  });
  it("stops asking once the drawing answers", () => {
    const spec = jobs();
    spec.edges.push({ from: "worker", to: "queue", label: "retry", dashed: true });
    spec.nodes[1].label = "Queue, max 100";
    expect(flowSuggestions(spec, partsOf(spec), null).map((found) => found.ask)).toEqual(["Make it clearer", "Add a copy of “Postgres” to read from", "Play it step by step"]);
  });
  it("points at a box no arrow touches and at an arrow with no words", () => {
    const spec = jobs();
    spec.nodes.push({ id: "log", label: "Audit", tone: "dim" });
    expect(flowSuggestions(spec, partsOf(spec), "node-log")[0].why).toBe("No arrow touches it");
    expect(flowSuggestions(spec, partsOf(spec), "edge-worker-db")[0].ask).toBe("Say what this arrow carries");
  });
});

describe("describeEdit", () => {
  it("names boxes by what is written on them, new ones too", () => {
    const before = jobs();
    const after = renderer().editFlow("", deadLetters).ok.spec;
    expect(deadLetters.map((edit) => describeEdit(edit, before, after))).toEqual(["Add a box, “Dead letters”", "Add a dashed arrow from Worker to Dead letters, “after 3 tries”"]);
    expect(describeEdit({ do: "remove", id: "queue" }, before, before)).toBe("Take out “Job queue” and its 2 arrows");
  });
});

describe("askFlow", () => {
  const answer = (changes: FlowEdit[], words = "") => JSON.stringify({ answer: words, changes });

  it("turns an answer into changes and keeps its description of the drawing apart", async () => {
    const ask = vi.fn().mockResolvedValue(answer([...deadLetters, { do: "about", text: "A failed job is set aside." }]));
    const got = await askFlow(ask, renderer(), ":::flow", "What if it crashes?", partsOf(jobs())[2]);
    expect(got).toMatchObject({ ok: true, proposal: { answer: "", about: { do: "about" } } });
    expect(got.ok && got.proposal.changes).toHaveLength(2);
    expect(ask.mock.calls[0][0]).toContain("the box `worker`");
  });
  it("sends a change that cannot be made back, and leaves it out if it stays wrong", async () => {
    const ask = vi.fn().mockResolvedValue(answer([deadLetters[0], { do: "connect", from: "wroker", to: "dead" }]));
    const got = await askFlow(ask, renderer(), ":::flow", "q", null);
    expect(ask).toHaveBeenCalledTimes(3);
    expect(ask.mock.calls[1][0]).toContain("there is no box `wroker`");
    expect(got.ok && got.proposal.changes.map((change) => change.words)).toEqual(["Add a box, “Dead letters”"]);
  });
  it("does not offer words an arrow already has, and says so when that is all there was", async () => {
    const said = { do: "relabel", from: "api", to: "queue", label: "push" };
    const ask = vi.fn(async (_instruction: string) => JSON.stringify({ answer: "", changes: ask.mock.calls.length === 1 ? [said] : [said, ...deadLetters] }));
    const got = await askFlow(ask, renderer(), "", "Make it clearer", null);
    expect(got.ok && got.proposal.changes.map(({ edit }) => edit)).toEqual(deadLetters);
    expect(ask.mock.calls[1][0]).toContain("already so");
  });
  it("sends back a new box that nothing leads to", async () => {
    const ask = vi.fn(async (_instruction: string) => answer(ask.mock.calls.length === 1 ? [deadLetters[0]] : deadLetters));
    const got = await askFlow(ask, renderer(), ":::flow", "q", null);
    expect(ask.mock.calls[1][0]).toContain("no arrow touches the new box `dead`");
    expect(got.ok && got.proposal.changes).toHaveLength(2);
  });
  it("sends back a box that holds only a measure, and takes one with a number in its name", async () => {
    const boxes = (label: string): FlowEdit[] => [{ do: "add", id: "dead", label, tone: "dim" }, deadLetters[1]];
    const ask = vi.fn(async (_instruction: string) => answer(ask.mock.calls.length === 1 ? boxes("< 1 ms") : boxes("2PC")));
    const got = await askFlow(ask, renderer(), ":::flow", "q", null);
    expect(ask.mock.calls[1][0]).toContain("holds only a measure, “< 1 ms”");
    expect(got.ok && got.proposal.changes).toHaveLength(2);
    expect(ask).toHaveBeenCalledTimes(2);
  });
  it("does not blame an answer for what was already wrong with the drawing", async () => {
    const ask = vi.fn().mockResolvedValue(answer(deadLetters));
    const crowded = renderer(() => ["the arrow api to queue is short"]);
    expect(await askFlow(ask, crowded, ":::flow", "q", null)).toMatchObject({ ok: true });
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it("takes an answer in words as one with nothing to keep", async () => {
    const got = await askFlow(vi.fn().mockResolvedValue(answer([], "It answers before the work starts.")), renderer(), ":::flow", "Why?", null);
    expect(got).toMatchObject({ ok: true, proposal: { answer: "It answers before the work starts.", changes: [], about: null } });
  });
  it("keeps every instruction within what the server accepts", async () => {
    const ask = vi.fn().mockResolvedValue("x".repeat(9000));
    await askFlow(ask, renderer(), ":::flow", "q".repeat(QUESTION_LIMIT), partsOf(jobs())[0]);
    expect(Math.max(...ask.mock.calls.map(([instruction]) => (instruction as string).length))).toBeLessThanOrEqual(8000);
  });
});

describe("previewProposal", () => {
  const proposal: FlowProposal = { question: "q", base: ":::flow", answer: "", changes: deadLetters.map((edit) => ({ edit, words: "" })), about: { do: "about", text: "With dead letters." } };

  it("holds back an arrow whose box is not ticked", () => {
    const preview = previewProposal(renderer(), proposal, new Set([1]));
    expect(preview).toMatchObject({ made: 0, fresh: [] });
    expect([...preview!.held]).toEqual([1]);
  });
  it("describes the drawing anew only when every change is kept", () => {
    expect(previewProposal(renderer(), proposal, new Set([0, 1]))?.edited.spec.desc).toBe("With dead letters.");
    expect(previewProposal(renderer(), proposal, new Set([0]))?.edited.spec.desc).toBeNull();
  });
});

it("says which boxes a new box goes round", () => {
  const spec = jobs();
  expect(describeEdit({ do: "box", name: "One machine", around: ["queue", "worker"] }, spec, spec)).toMatch(/^Draw a box round “.+” and “.+”, “One machine”$/);
  expect(describeEdit({ do: "box", name: "Server", around: ["api"] }, spec, spec)).toBe(`Draw a box round “${spec.nodes.find((node) => node.id === "api")?.label}”, “Server”`);
});
