import { describe, expect, it, vi } from "vitest";
import { askBlock, numbersNotSaid } from "./askBlock";
import { CLEARER } from "./clearer";
import type { Rendered } from "./renderWasm";

const SOURCE = ':::chart "x"\nlock | time\nMutex | 410\nAtomic | 9\n:::';
/** Stands in for the renderer: a chart needs at least one row, and every value has to be a number. */
const renderer = {
  editFlow: vi.fn(),
  proposalProblems: () => [],
  render: (block: string) => {
    const rows = block.split("\n").slice(2, -1);
    const wrong = rows.length === 0 ? ["no rows"] : rows.filter((row) => Number.isNaN(Number(row.split("|")[1])));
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

describe("holding a change against the block the author has", () => {
  const POINTS = ["A mutex takes 410 ns.", "A sharded lock takes 19 ns."];
  /** A model that reads `POINTS` in the text and the first of them in the chart, proposes `tries` in turn, and says which points each new version shows; the new version is V1 when `Math.random` says so. */
  const model = (tries: object[][], found: { shows: number[]; better: "V1" | "V2" | "same" }[]) => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    return vi.fn((instruction: string) => {
      if (instruction.includes("Write down what this section wants")) return Promise.resolve(JSON.stringify({ points: POINTS }));
      if (!instruction.includes("Two versions of one figure")) return Promise.resolve(JSON.stringify({ shown: [1], answer: "It hid the sharded lock.", changes: tries.shift() ?? [] }));
      const { shows, better } = found.shift() ?? { shows: [], better: "same" };
      return Promise.resolve(JSON.stringify({ "V1 shows": shows, "V2 shows": [1], better, why: "V1 shows the sharded lock and V2 does not.", wrong: [] }));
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
