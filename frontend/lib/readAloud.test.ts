import { describe, expect, it } from "vitest";
import { listenMinutesLeft, speechPieces } from "./readAloud";

describe("speech pieces", () => {
  it("keeps a short paragraph whole and collapses its line breaks", () => {
    expect(speechPieces("One thing.\n  Then   another.")).toEqual(["One thing. Then another."]);
  });

  it("cuts a long paragraph at sentence ends, never mid-sentence", () => {
    const sentence = "This sentence is about sixty characters long, give or take. ";
    const pieces = speechPieces(sentence.repeat(10));
    expect(pieces.length).toBeGreaterThan(2);
    expect(pieces.every((piece) => piece.length <= 220 && piece.endsWith("."))).toBe(true);
  });

  it("cuts one endless sentence at a space instead of overrunning", () => {
    const pieces = speechPieces("word ".repeat(200));
    expect(pieces.every((piece) => piece.length <= 220)).toBe(true);
    expect(pieces.join(" ").split(" ")).toHaveLength(200);
  });
});

describe("time left aloud", () => {
  it("speeds up with the rate and never shows 0 while text remains", () => {
    expect(listenMinutesLeft(9000, 1)).toBe(10);
    expect(listenMinutesLeft(9000, 1.5)).toBe(7);
    expect(listenMinutesLeft(30, 1.5)).toBe(1);
    expect(listenMinutesLeft(0, 1)).toBe(0);
  });
});
