import { describe, expect, it } from "vitest";
import { changesText, countChanges, countListChanges, isChanged, rebaseDraft, rebaseList, testResultText, countPartChanges, rebaseParts } from "./settingsDraft";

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

describe("countListChanges", () => {
  const key = (item: { k: string }) => item.k;
  it("counts records added, removed and edited once each", () => {
    const saved = [{ k: "a", v: 1 }, { k: "b", v: 1 }, { k: "c", v: 1 }];
    const draft = [{ k: "a", v: 1 }, { k: "b", v: 2 }, { k: "d", v: 1 }];
    expect(countListChanges(saved, draft, key)).toBe(3);
    expect(countListChanges(saved, saved.slice(), key)).toBe(0);
  });
});

describe("a saved value that changes under an open form", () => {
  it("keeps what was typed and follows the rest", () => {
    const saved = { brand: "Old", tagline: "a" };
    expect(rebaseDraft(saved, { brand: "Old", tagline: "typed" }, { brand: "New", tagline: "a" })).toEqual({ brand: "New", tagline: "typed" });
  });

  it("takes a list whole unless it was edited", () => {
    expect(rebaseDraft(["a"], ["a"], ["a", "b"])).toEqual(["a", "b"]);
    expect(rebaseDraft(["a"], ["c"], ["a", "b"])).toEqual(["c"]);
  });

  it("merges a list of records by key", () => {
    const key = (item: { k: string; v: number }) => item.k;
    const saved = [{ k: "a", v: 1 }, { k: "b", v: 1 }];
    const draft = [{ k: "a", v: 9 }, { k: "b", v: 1 }];
    const fresh = [{ k: "a", v: 1 }, { k: "b", v: 2 }, { k: "c", v: 1 }];
    expect(rebaseList(saved, draft, fresh, key)).toEqual([{ k: "a", v: 9 }, { k: "b", v: 2 }, { k: "c", v: 1 }]);
  });
});

describe("a form of several records saved together", () => {
  const saved = { digest: { on: false, day: "monday" }, letters: { sender: "a" } };
  const draft = { digest: { on: true, day: "monday" }, letters: { sender: "b" } };

  it("counts the changed fields of every record", () => {
    expect(countPartChanges(saved, draft)).toBe(2);
  });

  it("keeps what was typed in each record and follows the rest", () => {
    const fresh = { digest: { on: false, day: "friday" }, letters: { sender: "c" } };
    expect(rebaseParts(saved, draft, fresh)).toEqual({ digest: { on: true, day: "friday" }, letters: { sender: "b" } });
  });
});
