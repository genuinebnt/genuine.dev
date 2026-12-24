import { describe, expect, it } from "vitest";
import { latelyWords } from "./dials";

const lately = { days: 30, asked: 5, refused: 1, still_ask: 0, without_asking: [] };

describe("what the owner reads before leaving a change to the assistant", () => {
  it("says how often it asked and how often the answer was no", () => {
    expect(latelyWords(lately)).toBe("In the last 30 days it asked you 5 times, and you said no to 1.");
    expect(latelyWords({ ...lately, refused: 0 })).toContain("no to none");
    expect(latelyWords({ ...lately, refused: 5 })).toContain("no to all");
  });

  it("says what would go on asking", () => {
    expect(latelyWords({ ...lately, still_ask: 2 })).toContain("2 of them would still ask");
  });

  it("does not pretend to know when it never asked", () => {
    expect(latelyWords({ ...lately, asked: 0, refused: 0 })).toBe("You have not answered one of these in the last 30 days.");
  });
});
