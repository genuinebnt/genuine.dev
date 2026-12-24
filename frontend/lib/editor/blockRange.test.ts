import { NodeSelection, Selection, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { blockRunOf, blocksReached, boxBetween, selectBlocks, stepBlocks, tapBlock, targetBlocks } from "./blockRange";
import { p, testDoc, text } from "./testing";

const doc = testDoc([p(text("one")), { type: "horizontalRule" }, p(text("three")), { type: "horizontalRule" }, p(text("five"))]);
const indexes = (run: { first: number; last: number } | null) => run && [run.first, run.last];

describe("a selection of whole blocks", () => {
  it.each([
    [0, 0],
    [0, 1],
    [1, 2],
    [1, 3],
    [2, 4],
  ])("covers blocks %i to %i and not the rule or paragraph next to them", (first, last) => {
    const selection = selectBlocks(doc, first, last);
    expect(indexes(blockRunOf(selection))).toEqual([first, last]);
    expect(selection.content().content.childCount).toBe(last - first + 1);
  });

  it("comes back whole from the history's bookmark", () => {
    const selection = selectBlocks(doc, 1, 3);
    expect(indexes(blockRunOf(selection.getBookmark().resolve(doc) as Selection))).toEqual([1, 3]);
  });

  it("leaves words and carets to the block they are in", () => {
    const caret = TextSelection.create(doc, doc.child(0).nodeSize + doc.child(1).nodeSize + 2);
    expect(blockRunOf(caret)).toBeNull();
    expect(indexes(targetBlocks({ doc, selection: caret }))).toEqual([2, 2]);
  });
});

describe("the blocks a rectangle touches", () => {
  const row = (top: number) => ({ left: 100, right: 700, top, bottom: top + 40 });
  const blocks = [row(0), row(60), row(120), row(180)];

  it("is the run between the first and last touched, drawn in either direction", () => {
    expect(blocksReached(boxBetween({ x: 20, y: 70 }, { x: 300, y: 130 }), blocks, null)).toEqual({ first: 1, last: 2 });
    expect(blocksReached(boxBetween({ x: 300, y: 130 }, { x: 20, y: 70 }), blocks, null)).toEqual({ first: 1, last: 2 });
  });

  it("is nothing while the rectangle stays in the margin or in the gap between blocks", () => {
    expect(blocksReached(boxBetween({ x: 20, y: 0 }, { x: 90, y: 200 }), blocks, null)).toBeNull();
    expect(blocksReached(boxBetween({ x: 20, y: 45 }, { x: 300, y: 55 }), blocks, null)).toBeNull();
  });

  it("reaches from the blocks Shift keeps, which stay when it touches none", () => {
    const keep = { first: 3, last: 3 };
    expect(blocksReached(boxBetween({ x: 20, y: 70 }, { x: 300, y: 80 }), blocks, keep)).toEqual({ first: 1, last: 3 });
    expect(blocksReached(boxBetween({ x: 20, y: 0 }, { x: 90, y: 200 }), blocks, keep)).toEqual(keep);
  });
});

describe("tapping blocks while some are selected", () => {
  const run = { first: 3, last: 6 };
  it.each([
    ["above reaches up to it", 1, { first: 1, last: 6 }],
    ["below reaches down to it", 8, { first: 3, last: 8 }],
    ["the first lets it go", 3, { first: 4, last: 6 }],
    ["the last lets it go", 6, { first: 3, last: 5 }],
    ["one in the middle lets it and those after it go", 4, { first: 3, last: 3 }],
  ])("a tap on %s", (_, index, expected) => {
    expect(tapBlock(run, index)).toEqual(expected);
  });

  it("the only selected block leaves nothing selected", () => {
    expect(tapBlock({ first: 2, last: 2 }, 2)).toBeNull();
  });
});

describe("stepping through blocks with the arrow keys", () => {
  const step = (from: Selection, direction: -1 | 1, extend: boolean) => indexes(blockRunOf(stepBlocks(from, direction, extend) ?? from));

  it("goes to the neighbour of the end it leaves by, and stops at the page's ends", () => {
    expect(step(selectBlocks(doc, 1, 2), 1, false)).toEqual([3, 3]);
    expect(step(selectBlocks(doc, 1, 2), -1, false)).toEqual([0, 0]);
    expect(stepBlocks(selectBlocks(doc, 4, 4), 1, false)).toBeNull();
  });

  it("extends from where the selection began, and gives back what it took", () => {
    const up = stepBlocks(selectBlocks(doc, 2, 2), -1, true)!;
    expect(indexes(blockRunOf(up))).toEqual([1, 2]);
    expect(step(up, -1, true)).toEqual([0, 2]);
    expect(step(up, 1, true)).toEqual([2, 2]);
    expect(step(stepBlocks(up, 1, true)!, 1, true)).toEqual([2, 3]);
  });

  it("starts from a block picked as a node, and never from a caret", () => {
    expect(step(NodeSelection.create(doc, 5), 1, true)).toEqual([1, 2]);
    expect(stepBlocks(TextSelection.create(doc, 2), 1, false)).toBeNull();
  });
});
