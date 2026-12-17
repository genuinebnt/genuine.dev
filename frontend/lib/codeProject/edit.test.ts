import { describe, expect, it } from "vitest";
import { diffRegion, followEdit, lineCount } from "./edit";

const ten = Array.from({ length: 10 }, (_, i) => `l${i + 1}`).join("\n");

describe("diffRegion", () => {
  it("finds the changed lines between the common head and tail", () => {
    expect(diffRegion(ten, ten.replace("l5", "five"))).toEqual({ head: 4, removed: 1, added: 1 });
    expect(diffRegion("a\nb\nc", "a\nx\ny\nc")).toEqual({ head: 1, removed: 1, added: 2 });
  });

  it("sees a pure insertion and a pure deletion", () => {
    expect(diffRegion("a\nc", "a\nb\nc")).toEqual({ head: 1, removed: 0, added: 1 });
    expect(diffRegion("a\nb\nc", "a\nc")).toEqual({ head: 1, removed: 1, added: 0 });
  });

  it("is null when nothing changed", () => {
    expect(diffRegion(ten, ten)).toBeNull();
  });

  it("does not count the same line twice when the head and tail meet", () => {
    expect(diffRegion("a\na", "a\na\na")).toEqual({ head: 2, removed: 0, added: 1 });
  });
});

describe("followEdit", () => {
  it("shifts a step below an insertion and leaves one above it", () => {
    const region = { head: 3, removed: 0, added: 2 };
    expect(followEdit([[1, 2], [6, 8]], region)).toEqual({ ranges: [[1, 2], [8, 10]], lost: 0 });
  });

  it("grows a step that the insertion lands inside", () => {
    expect(followEdit([[2, 6]], { head: 3, removed: 0, added: 2 })).toEqual({ ranges: [[2, 8]], lost: 0 });
  });

  it("moves a step that starts right where lines were inserted", () => {
    expect(followEdit([[4, 5]], { head: 3, removed: 0, added: 2 })).toEqual({ ranges: [[6, 7]], lost: 0 });
  });

  it("shrinks a step when lines inside it are deleted, and shifts the ones below", () => {
    const region = { head: 4, removed: 2, added: 0 }; // lines 5-6 deleted
    expect(followEdit([[3, 8]], region)).toEqual({ ranges: [[3, 6]], lost: 0 });
    expect(followEdit([[9, 10]], region)).toEqual({ ranges: [[7, 8]], lost: 0 });
  });

  it("drops a step whose lines were all deleted, and counts it", () => {
    expect(followEdit([[5, 6], [9, 9]], { head: 4, removed: 2, added: 0 })).toEqual({ ranges: [[7, 7]], lost: 1 });
  });

  it("keeps a range in place when lines are rewritten in place", () => {
    expect(followEdit([[4, 6]], { head: 3, removed: 3, added: 3 })).toEqual({ ranges: [[4, 6]], lost: 0 });
  });

  it("clamps a range that was inside a block replaced by fewer lines", () => {
    expect(followEdit([[4, 8]], { head: 3, removed: 5, added: 2 })).toEqual({ ranges: [[4, 5]], lost: 0 });
  });
});

describe("lineCount", () => {
  it("counts an empty file as one line", () => {
    expect(lineCount("")).toBe(1);
    expect(lineCount("a\nb")).toBe(2);
  });
});
