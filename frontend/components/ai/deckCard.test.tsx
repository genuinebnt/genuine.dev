import { describe, expect, it } from "vitest";
import { factsOf } from "./deckCard";

describe("factsOf", () => {
  it("lists readable arguments, skips empty ones, cuts long text and stops at five", () => {
    const facts = factsOf({ slug: "wal", note: "", gone: null, long_text: "x".repeat(200), a: 1, b: 2, c: 3, d: 4, e: 5 });
    expect(facts[0]).toBe("slug: wal");
    expect(facts[1]).toMatch(/^long text: x+…$/);
    expect(facts[1].length).toBeLessThan(110);
    expect(facts).toHaveLength(5);
  });
});
