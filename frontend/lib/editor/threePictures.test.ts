import { describe, expect, it, vi } from "vitest";
import { mendPicture, writePictures, type PictureTools } from "./threePictures";

const TEXT = "The API pushes a job and replies at once. A worker takes the job from the queue. Without a queue the caller waits 200 ms; with one it waits 5 ms, and 8 ms at night.";

const tools = (over: Partial<PictureTools> = {}): PictureTools => ({
  renderer: {
    compileDiagram: (spec) => {
      const { title, nodes, edges } = spec as { title: string; nodes: { id: string }[]; edges: { from: string; to: string }[] };
      const lost = edges.find((edge) => !nodes.some(({ id }) => id === edge.to));
      if (lost) return { error: [`no node \`${lost.to}\``] };
      return { ok: { block: `:::flow "${title}"\n:::`, compiled: { svg: "", width: 1, height: 1, nodes: nodes.map(({ id }) => ({ id, x: 0, y: 0, width: 1, height: 1 })), edges: edges.map(({ from, to }) => `${from}-${to}`), problems: [] } } };
    },
    render: () => ({ diagnostics: [] }) as unknown as ReturnType<PictureTools["renderer"]["render"]>,
  },
  lint: async () => ({ ok: true }),
  ...over,
});

const FLOW = { kind: "flow", why: "The parts.", title: "How a job runs", nodes: [{ id: "api", label: "API" }, { id: "queue", label: "Queue" }], edges: [{ from: "api", to: "queue", label: "push" }] };
const SEQUENCE = { kind: "sequence", why: "The order.", people: ["API", "Queue"], messages: [{ from: "API", to: "Queue", text: "push #1; job" }, { from: "Queue", to: "API", text: "reply", reply: true }] };
const COMPARE = { kind: "compare", why: "With and without.", columns: ["Without", "With"], rows: [{ name: "Caller", cells: ["waits 200 ms", "waits 5 ms"] }, { name: "Reply", cells: ["after the job | late", "at once"] }] };
const answer = (pictures: unknown[], best = 0) => JSON.stringify({ best, pictures });

describe("writePictures", () => {
  it("offers three kinds with their reasons, the model's favourite first", async () => {
    const ask = vi.fn().mockResolvedValue(answer([FLOW, SEQUENCE, COMPARE], 1));
    const result = await writePictures(ask, TEXT, tools());
    if (!result.ok) throw new Error(result.problems.join());
    expect(result.pictures.map(({ name, why }) => [name, why])).toEqual([["What happens when", "The order."], ["Who talks to whom", "The parts."], ["Side by side", "With and without."]]);
    expect(result.pictures[1].size).toBe("2 boxes, 1 arrow");
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("writes the blocks itself, so signs in the words cannot break them", async () => {
    const result = await writePictures(vi.fn().mockResolvedValue(answer([FLOW, SEQUENCE, COMPARE])), TEXT, tools());
    if (!result.ok) throw new Error(result.problems.join());
    expect(result.pictures[1].block).toBe(":::mermaid\nsequenceDiagram\n  participant p1 as API\n  participant p2 as Queue\n  p1->>p2: push #35;1#59; job\n  p2-->>p1: reply\n:::");
    expect(result.pictures[2].block).toBe(":::matrix\n|  | Without | With |\n|---|---|---|\n| Caller | waits 200 ms | waits 5 ms |\n| Reply | after the job / late | at once |\n:::");
  });

  it("asks only for the picture that was wrong and keeps the others", async () => {
    const broken = { ...FLOW, edges: [{ from: "api", to: "ghost" }] };
    const ask = vi.fn().mockResolvedValueOnce(answer([broken, SEQUENCE, COMPARE])).mockResolvedValueOnce(answer([FLOW]));
    const result = await writePictures(ask, TEXT, tools());
    expect(result).toMatchObject({ ok: true, pictures: [{ kind: "flow" }, { kind: "sequence" }, { kind: "compare" }] });
    expect(ask.mock.calls[1][0]).toContain("flow: no node `ghost`");
    expect(ask.mock.calls[1][0]).not.toContain("after the job");
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("sends a number the text does not have back, and marks it when it stays", async () => {
    const invented = { ...COMPARE, rows: [COMPARE.rows[1], { name: "Caller", cells: ["waits 900 ms", "waits 5 ms"] }] };
    const ask = vi.fn().mockResolvedValue(answer([FLOW, SEQUENCE, invented]));
    const result = await writePictures(ask, TEXT, tools());
    if (!result.ok) throw new Error(result.problems.join());
    expect(ask.mock.calls[1][0]).toContain("“waits 900 ms” has a number that is not in the text");
    expect(result.pictures.find(({ kind }) => kind === "compare")?.madeUp).toEqual([{ label: "waits 900 ms", what: "number" }]);
  });

  it("asks once for a third kind and then offers the two there are", async () => {
    const ask = vi.fn().mockResolvedValueOnce(answer([FLOW, SEQUENCE])).mockResolvedValue(answer([FLOW]));
    const result = await writePictures(ask, TEXT, tools());
    expect(result).toMatchObject({ ok: true, pictures: [{ kind: "flow" }, { kind: "sequence" }] });
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("draws a chart only from numbers, one for each category", async () => {
    const chart = { kind: "chart", why: "", title: 'Wait "now"', unit: "ms", better: "lower", categories: ["Without", "With", "At night"], series: [{ name: "", values: [200, 5, 8] }] };
    const short = { ...chart, series: [{ name: "", values: [200, 5] }] };
    const ask = vi.fn().mockResolvedValueOnce(answer([short, FLOW, SEQUENCE])).mockResolvedValueOnce(answer([chart]));
    const result = await writePictures(ask, TEXT, tools());
    if (!result.ok) throw new Error(result.problems.join());
    expect(ask.mock.calls[1][0]).toContain("needs one number");
    expect(result.pictures.find(({ kind }) => kind === "chart")?.block).toBe(':::chart "Wait \'now\'" ms lower\n|  | Wait \'now\'\nWithout | 200\nWith | 5\nAt night | 8\n:::');
  });

  it("says what went wrong when nothing could be drawn", async () => {
    expect(await writePictures(vi.fn().mockResolvedValue("I would rather not."), TEXT, tools())).toMatchObject({ ok: false });
  });

  it("keeps the instruction within what the server takes, whatever went wrong", async () => {
    const long = { ...FLOW, title: "x".repeat(6_000), edges: Array.from({ length: 60 }, (_, at) => ({ from: "api", to: `ghost-${at}` })) };
    const ask = vi.fn().mockResolvedValue(answer([long, { ...long, kind: "sequence" }, { ...long, kind: "timeline" }]));
    await writePictures(ask, TEXT, tools());
    for (const [instruction] of ask.mock.calls) expect(instruction.length).toBeLessThanOrEqual(4_000);
  });
});

describe("mendPicture", () => {
  const drawn = async () => {
    const result = await writePictures(vi.fn().mockResolvedValue(answer([FLOW, SEQUENCE, COMPARE])), TEXT, tools());
    if (!result.ok) throw new Error(result.problems.join());
    return result.pictures[0];
  };

  it("keeps the reason, and tells the model what was seen", async () => {
    const ask = vi.fn().mockResolvedValue(JSON.stringify({ ...FLOW, why: undefined, title: "A job on its way" }));
    const mended = await mendPicture(ask, await drawn(), ["The worker is missing."], TEXT, tools());
    expect(mended).toMatchObject({ why: "The parts.", block: ':::flow "A job on its way"\n:::' });
    expect(ask.mock.calls[0][0]).toContain("The worker is missing.");
  });

  it("drops a correction that makes something up", async () => {
    const ask = vi.fn().mockResolvedValue(JSON.stringify({ ...FLOW, nodes: [...FLOW.nodes, { id: "kafka", label: "Kafka" }] }));
    expect(await mendPicture(ask, await drawn(), ["It is thin."], TEXT, tools())).toBeNull();
  });
});
