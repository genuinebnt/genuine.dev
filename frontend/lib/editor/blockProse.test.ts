import { describe, expect, it } from "vitest";
import { findWords, inUtf16, wordsInBlock } from "./blockProse";

describe("inUtf16", () => {
  it("moves every offset past an emoji", () => {
    const source = "🔒 | It is safe";
    const [passage] = inUtf16(source, [{ text: "It is safe", runs: [[0, 4, 10]], stand_ins: [] }]);
    expect(source.slice(passage.runs[0].sourceFrom)).toBe("It is safe");
  });
});

describe("wordsInBlock", () => {
  const text = "Before.\n\nteh first\n\nteh second\n\nteh third";
  const blocks = [
    { textFrom: 9, textTo: 18, pos: 9, sourceFrom: 20 },
    { textFrom: 20, textTo: 30, pos: 9, sourceFrom: 40 },
    { textFrom: 32, textTo: 41, pos: 10, sourceFrom: 5 },
  ];

  it("says which block, where in its source, and which of the same words", () => {
    expect(wordsInBlock(text, blocks, 20, 23)).toEqual({ pos: 9, from: 40, to: 43, words: "teh", nth: 1 });
    expect(wordsInBlock(text, blocks, 32, 35)).toEqual({ pos: 10, from: 5, to: 8, words: "teh", nth: 0 });
  });

  it("is null for the text around the blocks", () => {
    expect(wordsInBlock(text, blocks, 0, 6)).toBeNull();
  });
});

describe("findWords", () => {
  it("finds whole words only", () => {
    expect(findWords("cat concat cat", "cat").map(({ from }) => from)).toEqual([0, 11]);
  });

  it("sees through a line break and the curly quotes of a drawn block", () => {
    expect(findWords("It doesn’t\n  works", "doesn't works")).toEqual([{ from: 3, to: 18 }]);
  });

  it("takes signs in the words as written", () => {
    expect(findWords("Is it (a+b)?", "(a+b)")).toHaveLength(1);
  });
});
