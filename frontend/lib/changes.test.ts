import { describe, expect, it } from "vitest";
import { changedSinceRead, parseChangeNote } from "./changes";

describe("parseChangeNote", () => {
  it("reads code, removed and added marks as the board shows them", () => {
    expect(parseChangeNote("Fixed line 8: ~~Relaxed~~ ++Release++ in `cas`.")).toEqual([
      { kind: "text", text: "Fixed line 8: " },
      { kind: "del", text: "Relaxed" },
      { kind: "text", text: " " },
      { kind: "ins", text: "Release" },
      { kind: "text", text: " in " },
      { kind: "code", text: "cas" },
      { kind: "text", text: "." },
    ]);
  });

  it("keeps an unclosed or empty mark as typed, and doesn't nest marks inside code", () => {
    expect(parseChangeNote("a ~~b and ++ c")).toEqual([{ kind: "text", text: "a ~~b and ++ c" }]);
    expect(parseChangeNote("x ~~~~ y")).toEqual([{ kind: "text", text: "x ~~~~ y" }]);
    expect(parseChangeNote("`a ~~b~~`")).toEqual([{ kind: "code", text: "a ~~b~~" }]);
  });
});

describe("changedSinceRead", () => {
  const changedAt = "2026-10-31T12:00:00Z";
  const before = Date.parse("2026-10-30T09:00:00Z");
  const after = Date.parse("2026-11-01T09:00:00Z");

  it("is true for a reader who read the page before its newest note", () => {
    expect(changedSinceRead(changedAt, { percent: 100, updatedAt: before }, undefined)).toBe(true);
  });

  it("is false once they have seen the notes, or for a page they never opened", () => {
    expect(changedSinceRead(changedAt, { percent: 100, updatedAt: before }, after)).toBe(false);
    expect(changedSinceRead(changedAt, undefined, undefined)).toBe(false);
    expect(changedSinceRead(null, { percent: 40, updatedAt: before }, undefined)).toBe(false);
  });
});
