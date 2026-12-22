import { describe, expect, it } from "vitest";
import { changedSinceRead, diffPieces, diffSummary, editsHighlight, parseChangeNote, type DiffHunk } from "./changes";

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

describe("editsHighlight", () => {
  const changed: DiffHunk = {
    kind: "changed",
    new_index: 1,
    segments: [
      { edit: "equal", text: "The CAS must use " },
      { edit: "removed", text: "Relaxed" },
      { edit: "added", text: "Release" },
      { edit: "equal", text: " ordering." },
    ],
  };

  it("flags a changed paragraph whose old wording holds a highlighted quote", () => {
    expect(editsHighlight(changed, ["use Release ordering"])).toBe(false);
    expect(editsHighlight(changed, ["use Relaxed ordering"])).toBe(true);
  });

  it("never flags an added paragraph, and ignores empty quotes", () => {
    const added: DiffHunk = { kind: "added", new_index: 2, segments: [{ edit: "added", text: "Step 4." }] };
    expect(editsHighlight(added, ["Step 4."])).toBe(false);
    expect(editsHighlight(changed, ["  "])).toBe(false);
  });
});

describe("diffSummary", () => {
  it("counts the changed paragraphs and mentions the unchanged ones only when there are any", () => {
    expect(diffSummary({ hunks: [{ kind: "added", new_index: 0, segments: [] }], unchanged_paragraphs: 0, truncated: false })).toBe("1 paragraph changed");
    expect(diffSummary({ hunks: [], unchanged_paragraphs: 12, truncated: false })).toBe("0 paragraphs changed · 12 unchanged");
  });
});

describe("diffPieces", () => {
  const hunk = (...segments: DiffHunk["segments"]): DiffHunk => ({ kind: "changed", new_index: 0, segments });

  it("marks code instead of showing its backticks, also when an edit falls inside a span", () => {
    const edited = hunk({ edit: "equal", text: "Read `tag." }, { edit: "removed", text: "count` twice" }, { edit: "added", text: "counter` once" }, { edit: "equal", text: "." });
    expect(diffPieces(edited)).toEqual([
      { edit: "equal", text: "Read ", code: false },
      { edit: "equal", text: "tag.", code: true },
      { edit: "removed", text: "count", code: true },
      { edit: "removed", text: " twice", code: false },
      { edit: "added", text: "counter", code: true },
      { edit: "added", text: " once", code: false },
      { edit: "equal", text: ".", code: false },
    ]);
  });

  it("keeps marks as typed in a fenced block or when one is never closed", () => {
    for (const text of ["```rust\nlet a = 1;\n```", "a ` alone"]) {
      expect(diffPieces(hunk({ edit: "equal", text }))).toEqual([{ edit: "equal", text, code: false }]);
    }
  });
});
