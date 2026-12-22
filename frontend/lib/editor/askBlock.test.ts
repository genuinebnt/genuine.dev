import { describe, expect, it, vi } from "vitest";
import { askBlock, numbersNotSaid } from "./askBlock";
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
const answer = (...changes: object[]) => JSON.stringify({ answer: "", changes });

describe("asking about a block written as lines", () => {
  it("cannot be kept while the ticks that are left do not draw", async () => {
    const ask = vi.fn().mockResolvedValue(answer({ words: "Take both out", edits: [{ do: "remove", line: 3 }, { do: "remove", line: 4 }] }, { words: "Add Sharded", edits: [{ do: "after", line: 2, text: "Sharded | 19" }] }));
    const got = await askBlock(ask, renderer, { name: "chart", source: SOURCE }, "Only the sharded one", null, () => false);
    if (!got.ok) throw new Error(got.problems.join());
    expect(got.proposal.preview(new Set([0, 1]))).toMatchObject({ block: ':::chart "x"\nlock | time\nSharded | 19\n:::', made: 2, fresh: new Set([3]) });
    expect(got.proposal.preview(new Set([0]))).toBeNull();
  });
  it("sends back what cannot be drawn, with the reason", async () => {
    const ask = vi.fn().mockResolvedValueOnce(answer({ words: "x", edits: [{ do: "set", line: 3, text: "Mutex | many" }] })).mockResolvedValue(answer({ words: "x", edits: [{ do: "set", line: 3, text: "Mutex | 400" }] }));
    const got = await askBlock(ask, renderer, { name: "chart", source: SOURCE }, "Fix it", { id: "bar-Mutex", name: "Mutex", line: 3 }, () => false);
    expect(ask.mock.calls[1][0]).toContain("Mutex | many");
    expect(got).toMatchObject({ ok: true, proposal: { part: { name: "Mutex" }, changes: [{ words: "x" }] } });
  });

  it("says which number of a change nothing around the block gives", async () => {
    const ask = vi.fn().mockResolvedValue(answer({ words: "Add Sharded", edits: [{ do: "after", line: 4, text: "Sharded | 19" }] }, { words: "Add RwLock", edits: [{ do: "after", line: 4, text: "RwLock | 77" }] }));
    const got = await askBlock(ask, renderer, { name: "chart", source: SOURCE }, "Add the other locks", null, () => false);
    if (!got.ok) throw new Error(got.problems.join());
    expect(numbersNotSaid("chart", got.proposal, "The sharded lock took 19 ms.")).toEqual([[], ["77"]]);
    expect(numbersNotSaid("code", got.proposal, "")).toEqual([[], []]);
  });
});
