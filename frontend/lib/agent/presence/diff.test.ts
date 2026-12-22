import { describe, expect, it } from "vitest";
import { diffBlocks, touched, type Block } from "./diff";

const block = (text: string, type = "paragraph"): Block => ({ key: `${type}:${text}`, type, text });
const intro = block("A mutex is fine until a thread is descheduled.");
const tagged = block("On x86-64 only 48 bits are used. The rest are free.");
const queue = block("The queue itself is two atomics and a node type.");

describe("diffBlocks", () => {
  it("reads a reworded block as that block changed, not one removed and one added", () => {
    const diff = diffBlocks([intro, tagged, queue], [intro, block("On x86-64 only 48 bits are used. The spare bits hold a counter."), queue]);
    expect(diff.changed).toEqual([{ from: 1, to: 1 }]);
    expect(diff.inserted).toEqual([]);
    expect(diff.removed).toEqual([]);
  });

  it("finds an inserted block and leaves its neighbours alone", () => {
    const diff = diffBlocks([intro, queue], [intro, block("5-level paging uses 57 bits.", "callout"), queue]);
    expect(diff.inserted).toEqual([1]);
    expect(diff.kept).toEqual([{ from: 0, to: 0 }, { from: 1, to: 2 }]);
    expect(touched(diff)).toBe(1);
  });

  it("finds a removed block, and does not pair it with an unrelated new one", () => {
    const diff = diffBlocks([intro, tagged], [intro, block("Benchmarks come last.")]);
    expect(diff.removed).toEqual([1]);
    expect(diff.inserted).toEqual([1]);
    expect(diff.changed).toEqual([]);
  });

  it("reads a block that changed place as moved", () => {
    const diff = diffBlocks([intro, tagged, queue], [queue, intro, tagged]);
    expect(diff.moved).toEqual([{ from: 2, to: 0 }]);
    expect(diff.removed).toEqual([]);
    expect(diff.inserted).toEqual([]);
  });
});
