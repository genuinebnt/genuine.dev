import { describe, expect, it } from "vitest";
import { dayLabel, highlightsMarkdown, locateQuote, parseHighlights, type Highlight } from "./highlights";

const base: Highlight = {
  id: "a",
  slug: "queue",
  title: "Writing a lock-free queue",
  href: "/writing/queue",
  block: 13,
  quote: "We help: CAS tail forward and retry.",
  offset: 60,
  colour: "y",
  note: "",
  at: "2026-10-31T10:00:00.000Z",
};

describe("parseHighlights", () => {
  it("keeps whole highlights and drops the rest", () => {
    const raw = JSON.stringify([base, { ...base, id: 3 }, { ...base, colour: "red" }, { ...base, quote: "" }, null]);
    expect(parseHighlights(raw)).toEqual([base]);
  });

  it("treats corrupt or missing storage as no highlights", () => {
    expect(parseHighlights("{not json")).toEqual([]);
    expect(parseHighlights(null)).toEqual([]);
    expect(parseHighlights('{"a":1}')).toEqual([]);
  });
});

describe("locateQuote", () => {
  it("picks the occurrence nearest where it was made", () => {
    const text = "retry. then retry. and retry.";
    expect(locateQuote(text, "retry.", 14)).toBe(12);
    expect(locateQuote(text, "retry.", 40)).toBe(23);
  });

  it("reports a quote the block no longer has", () => {
    expect(locateQuote("rewritten paragraph", "retry.", 0)).toBe(-1);
  });
});

describe("highlightsMarkdown", () => {
  it("groups quotes and notes under each page's link", () => {
    const later = { ...base, id: "b", quote: "line one\nline two", note: " my note ", at: "2026-11-01T00:00:00.000Z" };
    const other = { ...base, id: "c", href: "/writing/raft", title: "Raft", at: "2026-10-30T00:00:00.000Z" };
    expect(highlightsMarkdown([later, base, other])).toBe(
      "# My highlights\n\n" +
        "## [Raft](/writing/raft)\n\n> We help: CAS tail forward and retry.\n\n" +
        "## [Writing a lock-free queue](/writing/queue)\n\n> We help: CAS tail forward and retry.\n\n> line one\n> line two\n\nmy note\n",
    );
  });
});

describe("dayLabel", () => {
  const now = new Date(2026, 10, 2, 15);
  it("says today and yesterday, then the date", () => {
    expect(dayLabel(new Date(2026, 10, 2, 1).toISOString(), now)).toBe("today");
    expect(dayLabel(new Date(2026, 10, 1, 23).toISOString(), now)).toBe("yesterday");
    expect(dayLabel(new Date(2026, 9, 27, 12).toISOString(), now)).toBe("27 Oct");
  });
});
