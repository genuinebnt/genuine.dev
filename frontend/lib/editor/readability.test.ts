import { describe, expect, it } from "vitest";
import { readingGrade, repeatedWord, syllables } from "./readability";

describe("syllables", () => {
  it("counts vowel groups and drops a silent final e", () => {
    expect(syllables("cat")).toBe(1);
    expect(syllables("make")).toBe(1);
    expect(syllables("database")).toBe(3);
    expect(syllables("atomically")).toBeGreaterThanOrEqual(4);
  });
});

describe("readingGrade", () => {
  const simple = "The cat sat on the mat. The dog ran to the park. We like to play in the sun. ".repeat(12);
  const dense = "Notwithstanding considerable architectural heterogeneity, transactional serialization necessitates comprehensive synchronization mechanisms throughout implementation. ".repeat(10);

  it("gives short plain sentences a low grade and long technical ones a high grade", () => {
    expect(readingGrade(simple)).toBeLessThan(4);
    expect(readingGrade(dense)).toBeGreaterThan(14);
  });

  it("stays silent when there is too little text to judge", () => {
    expect(readingGrade("A short note. Nothing more.")).toBeNull();
  });
});

describe("repeatedWord", () => {
  it("finds a word typed twice in a row, ignoring case", () => {
    expect(repeatedWord("It flushes the the log.")).toBe("the");
    expect(repeatedWord("Then Then it stops.")).toBe("Then");
  });

  it("leaves different words and bare numbers or single letters alone; an intended repeat like \"had had\" is still reported, as a note", () => {
    expect(repeatedWord("It had had a plan.")).toBe("had");
    expect(repeatedWord("That is theory, then the log.")).toBeNull();
    expect(repeatedWord("Pages 3 3 and a b b")).toBeNull();
  });
});
