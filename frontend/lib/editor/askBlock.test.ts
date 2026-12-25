import { describe, expect, it, vi } from "vitest";
import { askBlock, numbersNotSaid } from "./askBlock";
import { CLEARER, overwritten } from "./clearer";
import type { Rendered } from "./renderWasm";

const SOURCE = ':::chart "x"\nlock | time\nMutex | 410\nAtomic | 9\n:::';
/** Stands in for the renderer: a chart needs at least one row, and every value has to be a number. */
const renderer = {
  editFlow: vi.fn(),
  blockMarkdown: vi.fn(({ directive, body }: { directive: string; body: string }) => ({ ok: `:::${directive}\n${body}\n:::` })),
  compileStepped: vi.fn(),
  readStepped: () => null,
  compileChoreography: vi.fn(),
  proposalProblems: () => [],
  render: (block: string) => {
    const rows = block.split("\n").slice(2, -1);
    const wrong = rows.length === 0 ? ["no rows"] : rows.filter((row) => Number.isNaN(Number(row.split("|")[1])));
    if (!block.startsWith(":::chart")) return { diagnostics: [], html: "" } as unknown as Rendered;
    return { diagnostics: wrong.map((message) => ({ line: 1, message })) } as unknown as Rendered;
  },
};
const blind = { picture: () => Promise.resolve(null), section: "", say: () => {} };
const answer = (...changes: object[]) => JSON.stringify({ answer: "", changes });

describe("asking about a block written as lines", () => {
  it("cannot be kept while the ticks that are left do not draw", async () => {
    const ask = vi.fn().mockResolvedValue(answer({ words: "Take both out", edits: [{ do: "remove", line: 3 }, { do: "remove", line: 4 }] }, { words: "Add Sharded", edits: [{ do: "after", line: 2, text: "Sharded | 19" }] }));
    const got = await askBlock(ask, renderer, { name: "chart", source: SOURCE }, "Only the sharded one", null, () => false, blind);
    if (!got.ok) throw new Error(got.problems.join());
    expect(got.proposal.preview(new Set([0, 1]))).toMatchObject({ block: ':::chart "x"\nlock | time\nSharded | 19\n:::', made: 2, fresh: new Set([3]) });
    expect(got.proposal.preview(new Set([0]))).toBeNull();
  });
  it("sends back what cannot be drawn, with the reason", async () => {
    const ask = vi.fn().mockResolvedValueOnce(answer({ words: "x", edits: [{ do: "set", line: 3, text: "Mutex | many" }] })).mockResolvedValue(answer({ words: "x", edits: [{ do: "set", line: 3, text: "Mutex | 400" }] }));
    const got = await askBlock(ask, renderer, { name: "chart", source: SOURCE }, "Fix it", { id: "bar-Mutex", name: "Mutex", line: 3 }, () => false, blind);
    expect(ask.mock.calls[1][0]).toContain("Mutex | many");
    expect(got).toMatchObject({ ok: true, proposal: { part: { name: "Mutex" }, changes: [{ words: "x" }] } });
  });

  it("says which number of a change nothing around the block gives", async () => {
    const ask = vi.fn().mockResolvedValue(answer({ words: "Add Sharded", edits: [{ do: "after", line: 4, text: "Sharded | 19" }] }, { words: "Add RwLock", edits: [{ do: "after", line: 4, text: "RwLock | 77" }] }));
    const got = await askBlock(ask, renderer, { name: "chart", source: SOURCE }, "Add the other locks", null, () => false, blind);
    if (!got.ok) throw new Error(got.problems.join());
    expect(numbersNotSaid("chart", got.proposal, "The sharded lock took 19 ms.")).toEqual([[], ["77"]]);
    expect(numbersNotSaid("code", got.proposal, "")).toEqual([[], []]);
  });
});

describe("asking for another kind of block", () => {
  const timeline = JSON.stringify({ args: {}, body: "Mutex | 410\nAtomic | 9\nlock | time" });
  it("answers with the whole block as that kind, to keep or not", async () => {
    const ask = vi.fn().mockResolvedValue(timeline);
    const got = await askBlock(ask, renderer, { name: "chart", source: SOURCE }, "Turn it into a timeline", null, () => false, blind);
    if (!got.ok) throw new Error(got.problems.join());
    expect(got.proposal).toMatchObject({ answer: "Here it is as a timeline.", becomes: { kind: "timeline", missing: [] } });
    expect(got.proposal.preview(new Set([0]))?.block).toMatch(/^:::timeline\n/);
    expect(got.proposal.preview(new Set())).toBeNull();
    expect(ask).toHaveBeenCalledOnce();
  });

  it("lets the model say so when the words name no kind, and then asks which", async () => {
    const ask = vi.fn().mockResolvedValueOnce('{"another_kind": true}').mockResolvedValueOnce('{"to": "timeline"}').mockResolvedValue(timeline);
    const got = await askBlock(ask, renderer, { name: "chart", source: SOURCE }, "Show when each one came out instead", null, () => false, blind);
    expect(got).toMatchObject({ ok: true, proposal: { becomes: { kind: "timeline" } } });
  });

  it("changes the block after all when no other kind is meant", async () => {
    const ask = vi.fn().mockResolvedValueOnce('{"another_kind": true}').mockResolvedValueOnce('{"to": null}').mockResolvedValue(answer({ words: "x", edits: [{ do: "set", line: 3, text: "Mutex | 400" }] }));
    const got = await askBlock(ask, renderer, { name: "chart", source: SOURCE }, "Show it differently", null, () => false, blind);
    expect(got).toMatchObject({ ok: true, proposal: { changes: [{ words: "x" }] } });
    expect(ask.mock.calls[0][0]).toContain("another_kind");
    expect(ask.mock.calls[2][0]).not.toContain("another_kind");
  });
});

describe("what an answer writes over", () => {
  const calls = "sequenceDiagram\n  B->>A: create report\n  A-->>B: 202, job 7\n  W->>B: here is the file";
  it("names the lines whose words are all gone, and not the ones said in other words", () => {
    expect(overwritten(calls, "sequenceDiagram\n  B->>A: get state\n  A-->>B: running\n  A-->>B: link to the file")).toEqual(["create report", "202, job 7"]);
  });
  it("has nothing to say when the new lines stand beside the old ones or a number is put right", () => {
    expect(overwritten(calls, `${calls}\n  B->>A: get state`)).toEqual([]);
    expect(overwritten("Mutex | 410", "Mutex | 400")).toEqual([]);
  });
});

describe("holding a change against the block the author has", () => {
  const POINTS = ["A mutex takes 410 ns.", "A sharded lock takes 19 ns."];
  /** A model that reads `POINTS` in the text and the first of them in the chart, proposes `tries` in turn, and says which points each new version shows; the new version is V1 when `Math.random` says so. */
  const model = (tries: object[][], found: { shows: number[]; better: "V1" | "V2" | "same"; dropped?: string }[]) => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    return vi.fn((instruction: string) => {
      if (instruction.includes("Write down what this section wants")) return Promise.resolve(JSON.stringify({ points: POINTS }));
      if (!instruction.includes("Two versions of one figure")) return Promise.resolve(JSON.stringify({ shown: [1], answer: "It hid the sharded lock.", changes: tries.shift() ?? [] }));
      const { shows, better, dropped } = found.shift() ?? { shows: [], better: "same", dropped: undefined };
      return Promise.resolve(JSON.stringify({ "V1 shows": shows.map((point) => ({ point, by: "a row" })), "V2 shows": [{ point: 1, by: "a row" }], better, why: "V1 shows the sharded lock and V2 does not.", wrong: [], dropped: dropped ? [{ in: "V1", what: dropped }] : [] }));
    });
  };
  const add = (row: string) => [{ words: `Add ${row}`, edits: [{ do: "after", line: 4, text: row }] }];
  const clearer = async (ask: ReturnType<typeof model>, question = CLEARER) => {
    const got = await askBlock(ask, renderer, { name: "chart", source: SOURCE }, question, null, () => false, { ...blind, picture: (block) => Promise.resolve(`png of ${block.split("\n").length} lines`) });
    if (!got.ok) throw new Error(got.problems.join());
    return got.proposal;
  };

  it("shows both as a reader sees them, and says which part of the text only the new one has", async () => {
    const ask = model([add("Sharded | 19")], [{ shows: [1, 2], better: "V1" }]);
    const proposal = await clearer(ask);
    expect(ask.mock.calls.map((call) => (call as unknown[])[2])).toEqual([undefined, ["png of 5 lines"], ["png of 6 lines", "png of 5 lines"]]);
    expect(proposal).toMatchObject({ question: CLEARER, compared: { verdict: "better", why: "The new one shows the sharded lock and yours does not.", gained: [POINTS[1]], missing: [] } });
  });
  it("tries another way once when the first was no clearer, told what it still leaves out", async () => {
    const ask = model([add("RwLock | 7"), add("Sharded | 19")], [{ shows: [1], better: "V2" }, { shows: [1, 2], better: "V1" }]);
    const proposal = await clearer(ask);
    expect(ask.mock.calls[3][0]).toContain("Add RwLock | 7");
    expect(ask.mock.calls[3][0]).toContain(`It still does not show: ${POINTS[1]}`);
    expect(proposal.changes[0].words).toBe("Add Sharded | 19");
  });
  it("asks again for a clearer one that took something away, and prefers the one that did not", async () => {
    const ask = model([[{ words: "Write Sharded over Mutex", edits: [{ do: "set", line: 3, text: "Sharded | 19" }] }], add("Sharded | 19")], [{ shows: [1, 2], better: "V1", dropped: "the bar of the mutex" }, { shows: [1, 2], better: "V1" }]);
    const proposal = await clearer(ask);
    expect(ask.mock.calls[3][0]).toContain("It no longer shows the bar of the mutex.");
    expect(proposal).toMatchObject({ changes: [{ words: "Add Sharded | 19" }], compared: { wrong: [] } });
  });
  it("leaves the block alone when nothing it tried was clearer, whatever the model prefers", async () => {
    const proposal = await clearer(model([add("RwLock | 7"), add("Spin | 8")], [{ shows: [1], better: "V1" }, { shows: [1], better: "V1" }]));
    expect(proposal.changes).toEqual([]);
    expect(proposal.answer).toContain("I would leave this chart as it is");
  });
  it("does not take “not shown” and no change for an answer", async () => {
    const ask = model([[], add("Sharded | 19")], [{ shows: [1, 2], better: "V1" }]);
    expect((await clearer(ask)).changes).toHaveLength(1);
    expect(ask.mock.calls[2][0]).toContain(`changed nothing: ${POINTS[1]}`);
  });
  it("still offers what the author asked for in words when it is only as clear", async () => {
    const ask = model([add("RwLock | 7")], [{ shows: [], better: "same" }]);
    expect(await clearer(ask, "Add RwLock")).toMatchObject({ changes: [{ words: "Add RwLock | 7" }], compared: { verdict: "same" } });
    expect(ask).toHaveBeenCalledTimes(2);
  });
});
