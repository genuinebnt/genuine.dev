import { describe, expect, it } from "vitest";
import { DEFAULT_ANALYTICS_RULES, readRuleSentence, readShareLabel } from "./analyticsRules";

describe("what counts as a read", () => {
  it("keeps the board's title while a read still means the whole page", () => {
    expect(readShareLabel(DEFAULT_ANALYTICS_RULES)).toBe("Read to end");
  });

  it("changes the title as soon as either threshold moves, so the figure is never mislabelled", () => {
    expect(readShareLabel({ ...DEFAULT_ANALYTICS_RULES, read_depth: "75" })).toBe("Finished reading");
    expect(readShareLabel({ ...DEFAULT_ANALYTICS_RULES, read_seconds: "30" })).toBe("Finished reading");
  });

  it("says both thresholds in the sentence", () => {
    expect(readRuleSentence(DEFAULT_ANALYTICS_RULES)).toBe("Views that reached the end");
    expect(readRuleSentence({ ...DEFAULT_ANALYTICS_RULES, read_depth: "50", read_seconds: "30" })).toBe("Views that got 50% down and stayed 30 seconds");
  });
});
