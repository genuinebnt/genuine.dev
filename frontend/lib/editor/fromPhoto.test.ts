import { describe, expect, it, vi } from "vitest";
import { mendSketch, readPhoto, type FromPhoto, type Sketch, type SketchTools } from "./fromPhoto";

const tools = (over: Partial<SketchTools> = {}): SketchTools => ({
  renderer: {
    compileDiagram: (spec) => {
      const { title, nodes, edges } = spec as { title: string; nodes: { id: string }[]; edges: { from: string; to: string }[] };
      const lost = edges.find((edge) => !nodes.some(({ id }) => id === edge.to));
      if (lost) return { error: [`names a node \`${lost.to}\` that does not exist`] };
      return { ok: { block: `:::flow "${title}"\n:::`, compiled: { svg: "", width: 1, height: 1, nodes: nodes.map(({ id }) => ({ id, x: 0, y: 0, width: 1, height: 1 })), edges: edges.map(({ from, to }) => `${from}-${to}`), problems: [] } } };
    },
    render: () => ({ diagnostics: [] }) as unknown as ReturnType<SketchTools["renderer"]["render"]>,
  },
  lint: async () => ({ ok: true }),
  formulaProblem: async () => null,
  ...over,
});

const FLOW = { kind: "flow", title: "A job", nodes: [{ id: "api", label: "API" }, { id: "queue", label: "Queue" }], edges: [{ from: "api", to: "queue" }], unsure: ["Queue", ""] };
const CHART = { kind: "chart", title: "p99 wait", unit: "ms", better: "lower", by: "lock", categories: ["Mutex", "RwLock", "Lock-free"], series: [{ name: "", values: [48, 14, 3] }], numbers: "written" };
const saying = (...drawings: unknown[]) => JSON.stringify({ drawings, differs: "" });
const read = async (answer: string, over?: Partial<SketchTools>) => {
  const found = await readPhoto(vi.fn().mockResolvedValue(answer), tools(over), "");
  if (found.kind !== "read") throw new Error(JSON.stringify(found));
  return found;
};
const blockOf = async (drawing: unknown) => (await read(saying(drawing))).sketches[0].block;

describe("readPhoto", () => {
  it("makes the block of the kind that is drawn", async () => {
    expect(await blockOf(FLOW)).toBe(':::flow "A job"\n:::');
    expect(await blockOf(CHART)).toBe(':::chart "p99 wait" ms lower\nlock | p99 wait\nMutex | 48\nRwLock | 14\nLock-free | 3\n:::');
    expect(await blockOf({ kind: "table", header: ["Lock", "Reads"], rows: [["Mutex", "one"], ["RwLock", ""]] })).toBe(":::matrix\n| Lock | Reads |\n|---|---|\n| Mutex | one |\n| RwLock |  |\n:::");
    expect(await blockOf({ kind: "timeline", entries: [{ when: "2026", title: "Rewrite" }, { when: 2024, title: "First version", text: "in Go" }] })).toBe(":::timeline\n2026 | Rewrite\n2024 | First version | in Go\n:::");
    expect(await blockOf({ kind: "formula", tex: "$$L = \\lambda W$$" })).toBe(":::math\nL = \\lambda W\n:::");
    expect(await blockOf({ kind: "code", language: "Rust", code: "fn main() {\n    run();\n}\n" })).toBe("```rust\nfn main() {\n    run();\n}\n```");
    expect(await blockOf({ kind: "steps", steps: [{ title: 'Add the "index"', text: "once" }, { title: "Try it" }] })).toBe(":::steps\n:::step \"Add the 'index'\"\nonce\n:::\n:::step \"Try it\"\n:::\n:::");
    expect(await blockOf({ kind: "memory", name: "Node", repr: "C", fields: [{ name: "flag", type: "bool" }, { name: "count", type: "u64" }] })).toBe(":::memory\nstruct Node repr=C\n  flag: bool\n  count: u64\n:::");
  });

  it("copies a wide sketch as it is, where a picture made for a text would be cut down", async () => {
    const people = ["A", "B", "C", "D", "E", "F"];
    const ask = vi.fn().mockResolvedValue(saying({ kind: "sequence", people, messages: [{ from: "A", to: "F", text: "ask" }, { from: "F", to: "A", text: "tell", reply: true }] }, { kind: "table", header: ["", "1", "2", "3", "4"], rows: [["a", "", "", "", ""]] }));
    expect(await readPhoto(ask, tools(), "")).toMatchObject({ sketches: [{ kind: "sequence", size: "6 parts, 2 messages" }, { kind: "table", size: "1 row, 4 columns" }] });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("never draws a number nobody gave", async () => {
    const holes = { ...CHART, series: [{ name: "", values: [48, null, ""] }] };
    expect(await readPhoto(vi.fn().mockResolvedValue(saying(holes)), tools(), "")).toMatchObject({ kind: "failed", problems: [expect.stringContaining("needs one number")] });
    const ask = vi.fn().mockResolvedValue(saying({ ...CHART, numbers: "none", series: [{ name: "", values: [] }] }));
    expect(await readPhoto(ask, tools(), "")).toMatchObject({ kind: "read", sketches: [], left: [expect.stringContaining("“p99 wait” has no numbers")] });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("says in the title that numbers were read off a scale, also when the model does not say where they are from", async () => {
    for (const numbers of ["axis", undefined]) {
      const [sketch] = (await read(saying({ ...CHART, numbers }))).sketches;
      expect(sketch.estimated).toBe(true);
      expect(sketch.block).toContain(':::chart "p99 wait (estimated)" ms');
    }
    expect((await read(saying(CHART))).sketches[0].estimated).toBe(false);
  });

  it("keeps the drawings that came out, in their order, and says which did not", async () => {
    const broken = { kind: "timeline", entries: [] };
    const found = await read(saying(CHART, broken, FLOW));
    expect(found.sketches.map(({ kind }) => kind)).toEqual(["chart", "flow"]);
    expect(found.left).toEqual([expect.stringContaining("There is a timeline on it that could not be made")]);
    expect((await read(saying(FLOW, FLOW, FLOW, FLOW))).left).toEqual([expect.stringContaining("more than three")]);
  });

  it("sends what the renderer refused, and a kind there is not, back with the answer", async () => {
    const ask = vi.fn()
      .mockResolvedValueOnce(saying({ ...FLOW, edges: [{ from: "api", to: "ghost" }] }))
      .mockResolvedValueOnce(saying({ kind: "mindmap" }))
      .mockResolvedValueOnce(saying(FLOW));
    expect(await readPhoto(ask, tools(), "")).toMatchObject({ kind: "read", sketches: [{ kind: "flow", unsure: [{ label: "Queue" }] }] });
    expect(ask.mock.calls[1][0]).toContain("names a node `ghost` that does not exist");
    expect(ask.mock.calls[1][0]).toContain('"to":"ghost"');
    expect(ask.mock.calls[2][0]).toContain("“mindmap” is not one of the kinds");
  });

  it("passes on what the author says, and what in it the photo does not bear out", async () => {
    const ask = vi.fn().mockResolvedValue(JSON.stringify({ drawings: [CHART], differs: "You say four bars; there are three." }));
    expect(await readPhoto(ask, tools(), " a chart of p99 ")).toMatchObject({ differs: "You say four bars; there are three." });
    expect(ask.mock.calls[0][1]).toBe("The photo is attached. What the author says about it: a chart of p99");
  });

  it("makes nothing out of a photo that shows no such thing", async () => {
    const ask = vi.fn().mockResolvedValue('{"not":"a cat on a keyboard"}');
    expect(await readPhoto(ask, tools(), "")).toEqual<FromPhoto>({ kind: "other", what: "a cat on a keyboard" });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("keeps the instruction within what the server takes, whatever went wrong", async () => {
    const ask = vi.fn().mockResolvedValue(saying({ ...FLOW, title: "x".repeat(9_000), edges: Array.from({ length: 40 }, (_, at) => ({ from: "api", to: `a-node-that-is-not-there-${at}` })) }));
    await readPhoto(ask, tools(), "");
    await mendSketch(ask, tools(), { kind: "code", name: "code", block: "x".repeat(9_000), size: "", unsure: [], estimated: false, faults: [] }, Array.from({ length: 40 }, () => "a problem that takes a whole line to describe"), "");
    expect(ask).toHaveBeenCalledTimes(4);
    for (const [instruction] of ask.mock.calls) expect(instruction.length).toBeLessThanOrEqual(8_000);
  });
});

describe("mendSketch", () => {
  const sketch: Sketch = { kind: "chart", name: "a chart", block: ":::chart", size: "", unsure: [], estimated: false, faults: [] };

  it("takes the corrected drawing only when it is still the same kind", async () => {
    expect(await mendSketch(async () => saying(FLOW, CHART), tools(), sketch, ["RwLock is 14."], "")).toMatchObject({ kind: "chart" });
    expect(await mendSketch(async () => saying(FLOW), tools(), sketch, ["RwLock is 14."], "")).toBeNull();
  });
});
