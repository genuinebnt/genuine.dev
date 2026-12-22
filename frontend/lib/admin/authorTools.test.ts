import { describe, expect, it } from "vitest";
import {
  compactCount,
  linksToShow,
  goalHeading,
  importKindOf,
  importSummary,
  nextSlotLabel,
  type ReviewLink,
} from "./authorTools";

const link = (token: string, state: ReviewLink["state"]): ReviewLink => ({
  token,
  state,
  access: "comment",
  expires_at: "2026-11-08T00:00:00Z",
  created_at: "2026-11-01T00:00:00Z",
  comments: 0,
  unresolved: 0,
  views: 0,
});

describe("linksToShow", () => {
  const tokens = (links: ReviewLink[]) => linksToShow(links).map((shown) => shown.token);

  it("shows every open link, not only the newest", () => {
    expect(tokens([link("a", "revoked"), link("b", "open"), link("c", "open")])).toEqual(["b", "c"]);
  });

  it("keeps a closed link while its comments wait for an answer", () => {
    expect(tokens([link("a", "expired"), { ...link("b", "expired"), unresolved: 2 }])).toEqual(["b"]);
  });
});

describe("compactCount", () => {
  it("keeps one decimal under a hundred thousand", () => {
    expect(compactCount(980)).toBe("980");
    expect(compactCount(9812)).toBe("9.8k");
    expect(compactCount(10_000)).toBe("10k");
    expect(compactCount(123_456)).toBe("123k");
  });
});

describe("goalHeading", () => {
  it("spells small goals out and keeps the singular right", () => {
    expect(goalHeading(2)).toBe("Two posts a month, kept honest.");
    expect(goalHeading(1)).toBe("One post a month, kept honest.");
    expect(goalHeading(12)).toBe("12 posts a month, kept honest.");
  });
});

describe("nextSlotLabel", () => {
  const wednesday = new Date("2026-11-04T09:00:00Z");
  it("names the weekday, or today", () => {
    expect(nextSlotLabel({ date: "2026-11-10", hour: 9 }, wednesday)).toBe("next slot Tue");
    expect(nextSlotLabel({ date: "2026-11-04", hour: 9 }, wednesday)).toBe("next slot today");
    expect(nextSlotLabel(null, wednesday)).toBeNull();
  });
});

describe("importKindOf", () => {
  it("knows notebooks and Markdown by extension and refuses the rest", () => {
    expect(importKindOf("Latency.IPYNB")).toBe("notebook");
    expect(importKindOf("ms-queue.md")).toBe("markdown");
    expect(importKindOf("notes.mdx")).toBe("markdown");
    expect(importKindOf("queue.rs")).toBeNull();
  });
});

describe("importSummary", () => {
  const result = { slug: "s", title: "t", headings: 1, code_blocks: 3, paragraphs: 2, figures: 0 };

  it("reads like the board's toast and leaves out what the draft has none of", () => {
    expect(importSummary(result)).toBe("1 heading, 3 code blocks, 2 paragraphs");
  });

  it("names figures when a notebook brought some", () => {
    expect(importSummary({ ...result, headings: 0, figures: 1 })).toBe("3 code blocks, 2 paragraphs, 1 figure");
  });

  it("says so when nothing came across", () => {
    expect(importSummary({ ...result, headings: 0, code_blocks: 0, paragraphs: 0 })).toBe("an empty draft");
  });
});
