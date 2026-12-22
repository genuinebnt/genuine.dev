import { describe, expect, it } from "vitest";
import { stepLabel, took, tokensText } from "./steps";

const call = (tool: string, args: unknown = {}) => ({ id: "c", tool, args });

describe("stepLabel", () => {
  it("names the post a read was about", () => {
    expect(stepLabel(call("docs.get", { slug: "reclaiming-memory" }))).toBe("Read “reclaiming-memory”");
    expect(stepLabel(call("docs.get"))).toBe("Read");
  });

  it("says what a search looked for, and falls back to the tool's own words", () => {
    expect(stepLabel(call("site.search", { query: "hazard pointers" }))).toBe("Searched the site for “hazard pointers”");
    expect(stepLabel(call("tags.merge"))).toBe("Tags merge");
  });

  it("shortens a research question that runs to a paragraph", () => {
    expect(stepLabel(call("web.research", { question: "How does RCU work?" }))).toBe("Searched the web for “How does RCU work?”");
    expect(stepLabel(call("web.research", { question: "word ".repeat(60) })).length).toBeLessThan(110);
  });
});

describe("took and tokensText", () => {
  it("reads milliseconds and seconds", () => {
    expect(took(14)).toBe("14 ms");
    expect(took(2140)).toBe("2.1 s");
    expect(took(31_000)).toBe("31 s");
  });

  it("rounds tokens to thousands from a thousand up", () => {
    expect(tokensText(800, 100)).toBe("900 tokens");
    expect(tokensText(900, 300)).toBe("1.2k tokens");
  });

  it("says what share of the input came from the provider's cache", () => {
    expect(tokensText(800, 100, 736)).toBe("900 tokens · cache 92%");
    expect(tokensText(800, 100, 0)).toBe("900 tokens");
  });
});
