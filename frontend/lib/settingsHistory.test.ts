import { describe, expect, it } from "vitest";
import { describeChange } from "./settingsHistory";

describe("describeChange", () => {
  it("names only the fields that differ, with the old and the new value", () => {
    expect(describeChange({ content: "summary", items: "all" }, { content: "full", items: "all" })).toEqual(["content: summary → full"]);
  });

  it("says a first save is a first save", () => {
    expect(describeChange(null, { items: "20" })).toEqual(["first saved"]);
  });

  it("stops at three fields and counts the rest", () => {
    const before = { a: 1, b: 1, c: 1, d: 1, e: 1 };
    const after = { a: 2, b: 2, c: 2, d: 2, e: 2 };
    expect(describeChange(before, after)).toHaveLength(4);
    expect(describeChange(before, after)[3]).toBe("+2 more");
  });

  it("shows a field that was added or removed as not set", () => {
    expect(describeChange({ a: 1 }, { a: 1, b: true })).toEqual(["b: not set → true"]);
  });

  it("cuts a long value so a row stays one line", () => {
    const [phrase] = describeChange({ name: "x".repeat(80) }, { name: "y" });
    expect(phrase.length).toBeLessThan(60);
  });
});
