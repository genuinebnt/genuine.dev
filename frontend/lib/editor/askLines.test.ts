import { describe, expect, it, vi } from "vitest";
import { askForChanges, type CheckBlock } from "./askChanges";
import { editLines, lineEdits, type LineEdit } from "./askLines";
import type { Ask } from "./repairLoop";
import { QUESTION_LIMIT } from "./askFlow";

const CHART = ':::chart "p99" µs lower\nlock | 32 threads\nMutex | 410\nRwLock | 71\nAtomic | 9\n:::';
const change = (...edits: LineEdit[]) => ({ words: "A change", edits });
const made = (...edits: LineEdit[]) => {
  const result = editLines(CHART, [change(...edits)]);
  return "ok" in result ? result.ok : result.error;
};

describe("editLines", () => {
  it("counts by the lines it was given, whatever the other edits do", () => {
    expect(made({ do: "remove", line: 3 }, { do: "after", line: 2, text: "Sharded | 19" }, { do: "set", line: 5, text: "Atomic | 8" })).toEqual({
      block: ':::chart "p99" µs lower\nlock | 32 threads\nSharded | 19\nRwLock | 71\nAtomic | 8\n:::',
      fresh: [3, 5],
    });
  });
  it("puts lines in another order in the places they had, with what was written in them", () => {
    expect(made({ do: "set", line: 5, text: "Atomic | 8" }, { do: "order", lines: [5, 4, 3] })).toEqual({
      block: ':::chart "p99" µs lower\nlock | 32 threads\nAtomic | 8\nRwLock | 71\nMutex | 410\n:::',
      fresh: [3],
    });
  });
  it("refuses the closing line, a line that is not there and a line changed twice", () => {
    expect(made({ do: "set", line: 6, text: "x" })).toMatch(/no line 6/);
    expect(made({ do: "remove", line: 0 })).toMatch(/no line 0/);
    expect(made({ do: "remove", line: 1 })).toMatch(/cannot be removed/);
    expect(made({ do: "remove", line: 3 }, { do: "set", line: 3, text: "x" })).toMatch(/twice/);
  });
});

const drawable = (block: string) => block.split("\n").slice(2, -1).filter((row) => !/\| \d+$/.test(row)).map((row) => `“${row}” has no number`);
const asked = { block: CHART, syntax: "rows", check: drawable as CheckBlock };
const askLines = (ask: Ask, { block, syntax, check }: typeof asked, question: string, part: Parameters<typeof askForChanges>[5]) => askForChanges(ask, block, lineEdits(block, syntax), check, question, part);

describe("asking for changes to lines", () => {
  it("sends back what cannot be drawn and keeps the corrected answer, one tick to a change", async () => {
    const right = { answer: "", changes: [change({ do: "after", line: 5, text: "Sharded | 19" }), change({ do: "order", lines: [5, 4, 3] })] };
    const ask = vi.fn().mockResolvedValueOnce(JSON.stringify({ changes: [change({ do: "after", line: 5, text: "Sharded | fast" })] })).mockResolvedValueOnce(JSON.stringify(right));
    const answer = await askLines(ask, asked, "Add the 19", null);
    expect(ask.mock.calls[1][0]).toContain("“Sharded | fast” has no number");
    if (!answer.ok) throw new Error("no answer");
    expect(answer.proposal.changes).toHaveLength(2);
    expect(editLines(CHART, answer.proposal.changes.slice(0, 1))).toMatchObject({ ok: { block: expect.stringContaining("Atomic | 9\nSharded | 19") } });
  });
  it("does not blame an answer for what was wrong before it", async () => {
    const broken = { ...asked, block: CHART.replace("410", "many") };
    const answer = await askLines(vi.fn().mockResolvedValue(JSON.stringify({ changes: [change({ do: "remove", line: 5 })] })), broken, "Leave Atomic out", null);
    expect(answer.ok).toBe(true);
  });
  it("never asks for more than the server takes, and names the tapped part", async () => {
    const ask = vi.fn().mockResolvedValue("x".repeat(9000));
    await askLines(ask, { ...asked, syntax: "s".repeat(3000) }, "q".repeat(QUESTION_LIMIT), { id: "r", name: "Mutex", line: 3 });
    for (const [instruction] of ask.mock.calls) expect((instruction as string).length).toBeLessThanOrEqual(8000);
    expect(ask.mock.calls[0][0]).toContain("“Mutex”, on line 3");
  });
});
