import { describe, expect, it, vi } from "vitest";
import { drawnWords, flowchartWords, isFlowchart, missingWords, writeRecipe } from "./drawingRecipe";
import type { DiagramCompiled } from "./renderWasm";

const OLD = `:::diagram "How a job runs"\n<svg viewBox="0 0 9 9"><defs><marker id="a"/></defs><g id="node-api"><text x="1">API &amp; <tspan>gateway</tspan></text></g><g><text>Queue</text></g></svg>\n:::`;
const compiled = (block: string): { ok: DiagramCompiled } => ({ ok: { block, compiled: { svg: "", width: 1, height: 1, nodes: [], edges: [], problems: [] } } });

describe("the words of an old drawing", () => {
  it("are read as written, tags and entities aside", () => {
    expect(drawnWords(OLD)).toEqual(["API & gateway", "Queue"]);
  });
  it("count as kept wherever the recipe has them, whole", () => {
    expect(missingWords(["API & gateway", "Queue", "Q"], "api: api & Gateway\nq: Job queue")).toEqual([]);
    expect(missingWords(["Que"], "q: Job queue")).toEqual(["Que"]);
  });
  it("count as kept when a drawing breaks them into lines", () => {
    expect(missingWords(["A www.example.com (RD=1)"], `<text x="1"><tspan x="1">A</tspan><tspan x="1">www.example.com</tspan><tspan x="1">(RD=1)</tspan></text>`)).toEqual([]);
  });
  it("may be shorter in a long label, but not without its numbers", () => {
    const block = "root -> resolver: referral: com NS\napi -> queue: retry after a while";
    expect(missingWords(["referral: com NS, plus addresses", "retry after 30 seconds"], block)).toEqual(["retry after 30 seconds"]);
  });
});

describe("a Mermaid flowchart", () => {
  const FLOW = ':::mermaid\ngraph LR\n  A[Client<br/>app] -->|asks| B(("Gateway"))\n  B -- fails --> C[(Postgres)]\n  B --> D{Known?} %% [not this]\n:::';
  it("gives the words of its boxes and arrows", () => {
    expect(flowchartWords(FLOW).sort()).toEqual(["Client app", "Gateway", "Known?", "Postgres", "asks", "fails"]);
  });
  it("is told from a sequence, which a recipe cannot say", () => {
    expect(isFlowchart(FLOW)).toBe(true);
    expect(isFlowchart(":::mermaid\nsequenceDiagram\n  A->>B: a graph\n:::")).toBe(false);
  });
  it("is read as its source, and what the recipe leaves out is named", async () => {
    const ask = vi.fn().mockResolvedValue('{"nodes":[]}');
    const got = await writeRecipe(ask, { compileDiagram: () => compiled("a: Client app\nb: Gateway\nc: Postgres\na -> b: asks\nb -> c: fails") }, FLOW);
    expect(ask.mock.calls[0]).toEqual([expect.stringContaining("Mermaid source"), expect.stringMatching(/^graph LR/)]);
    expect(got).toMatchObject({ kind: "written", missing: ["Known?"] });
  });
});

describe("writeRecipe", () => {
  it("keeps the caption the owner wrote, whatever title the model gives", async () => {
    const compileDiagram = vi.fn().mockReturnValue(compiled("a: API & gateway\nq: Queue"));
    await writeRecipe(vi.fn().mockResolvedValue('{"title":"Mine","nodes":[]}'), { compileDiagram }, OLD);
    expect(compileDiagram.mock.calls[0][0]).toMatchObject({ title: "How a job runs" });
  });
  it("sends a forgotten box back, and says what is still missing", async () => {
    const ask = vi.fn().mockResolvedValue('{"nodes":[]}');
    const got = await writeRecipe(ask, { compileDiagram: () => compiled("a: API & gateway") }, OLD);
    expect(ask.mock.calls[1][0]).toContain("“Queue” is written in the drawing");
    expect(got).toEqual({ kind: "written", block: "a: API & gateway", missing: ["Queue"] });
  });
  it("gives up on a picture whose boxes mostly stand apart, whatever the model makes of it", async () => {
    const bars = { nodes: ["a", "b", "c", "d", "e"].map((id) => ({ id })), edges: [{ from: "b", to: "c" }] };
    expect(await writeRecipe(vi.fn().mockResolvedValue(JSON.stringify(bars)), { compileDiagram: () => compiled("a: API & gateway") }, OLD)).toMatchObject({ kind: "other" });
  });
  it("takes no for an answer when the picture is not boxes and arrows", async () => {
    const got = await writeRecipe(vi.fn().mockResolvedValue('{"not":"a plot of latency"}'), { compileDiagram: vi.fn() }, OLD);
    expect(got).toEqual({ kind: "other", what: "a plot of latency" });
  });
});
