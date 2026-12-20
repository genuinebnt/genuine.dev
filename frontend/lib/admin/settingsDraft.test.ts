import { describe, expect, it } from "vitest";
import { changesText, countChanges, isChanged, testResultText } from "./settingsDraft";

describe("countChanges", () => {
  it("counts each field that differs, including lists compared by value", () => {
    const saved = { name: "a", tags: ["x"], on: true };
    expect(countChanges(saved, { name: "b", tags: ["x"], on: false })).toBe(2);
    expect(countChanges(saved, { name: "a", tags: ["x", "y"], on: true })).toBe(1);
    expect(countChanges(saved, { ...saved })).toBe(0);
  });

  it("counts a field that only one side has", () => {
    expect(countChanges<Record<string, number>>({ a: 1 }, { a: 1, b: 2 })).toBe(1);
  });
});

describe("isChanged", () => {
  it("compares one field by value", () => {
    expect(isChanged({ a: [1] }, { a: [1] }, "a")).toBe(false);
    expect(isChanged({ a: [1] }, { a: [2] }, "a")).toBe(true);
  });
});

describe("texts", () => {
  it("says change once and changes after", () => {
    expect(changesText(1)).toBe("1 change");
    expect(changesText(2)).toBe("2 changes");
  });
  it("names a test result with its time or reason", () => {
    expect(testResultText({ ok: true, ms: 412 })).toBe("OK · 412 ms");
    expect(testResultText({ ok: false, reason: "sender" })).toBe("Failed · sender");
  });
});
