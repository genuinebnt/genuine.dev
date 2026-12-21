import { describe, expect, it } from "vitest";
import { addLine, sheetBytes, sheetFill, sheetSize, voiceSummary, type Voice } from "./styleSheet";

const voice = (over: Partial<Voice>): Voice => ({
  posts: 10,
  words: 12000,
  too_few: false,
  sentence: { low: 9, middle: 14, high: 21 },
  first_person_percent: 2,
  hedge_percent: 0.3,
  spelled_one_way: [],
  never_written: [],
  code_early_posts: 6,
  lines: [],
  ...over,
});

describe("the style sheet", () => {
  it("counts bytes, not characters, as the server does", () => {
    expect(sheetBytes("é")).toBe(2);
    expect(sheetFill("x".repeat(1024))).toBe(50);
    expect(sheetFill("x".repeat(5000))).toBe(100);
  });

  it("says its size the way the board does", () => {
    expect(sheetSize("")).toBe("0.0 KB of 2 KB");
    expect(sheetSize("x".repeat(300))).toBe("0.3 KB of 2 KB");
  });

  it("adds a proposed line once", () => {
    const once = addLine("Voice: plain.", "Short intros.");
    expect(once).toBe("Voice: plain.\nShort intros.");
    expect(addLine(once, "Short intros.")).toBe(once);
    expect(addLine("", "Short intros.")).toBe("Short intros.");
  });

  it("tells a writer with too few posts what to do", () => {
    expect(voiceSummary(voice({ too_few: true, posts: 1, sentence: null }))).toMatch(/at least 3/);
    expect(voiceSummary(voice({}))).toBe("Sentences run about 14 words (usually 9 to 21). Read 10 posts, 12,000 words. Only these numbers are kept, never the text.");
  });
});
