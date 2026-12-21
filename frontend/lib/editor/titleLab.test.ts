import { describe, expect, it } from "vitest";
import { LAB_COUNT, measureOpening, measureTitle, parseLab, parseTldr, slugFollowing, tldrCallout } from "./titleLab";

describe("parseLab", () => {
  it("reads the labelled lines, with quotes and bullets around them, and ignores the rest", () => {
    const answer = ["Sure! Here you go:", '- TITLE: "Writing a lock-free queue in Rust"', "TITLE: Fixing ABA", "OPENING: A queue that never locks sounds simple.", "opening: “Then a recycled address fools it.”", "Hope this helps"].join("\n");
    expect(parseLab(answer)).toEqual({ titles: ["Writing a lock-free queue in Rust", "Fixing ABA"], openings: ["A queue that never locks sounds simple.", "Then a recycled address fools it."] });
  });

  it("drops repeats and keeps at most five of each", () => {
    const answer = [...Array.from({ length: 8 }, (_, n) => `TITLE: Title ${n}`), "TITLE: title 0"].join("\n");
    const { titles } = parseLab(answer);
    expect(titles).toHaveLength(LAB_COUNT);
    expect(new Set(titles.map((title) => title.toLowerCase())).size).toBe(LAB_COUNT);
  });
});

describe("measuring", () => {
  it("says a title past sixty characters is cut near the sixtieth, at a word", () => {
    const measured = measureTitle("Why my lock-free queue lost items: the ABA bug, found and fixed with tagged pointers");
    expect(measured.over).toBe(true);
    expect(measured.length).toBe(84);
    expect(measured.shown).toBe("Why my lock-free queue lost items: the ABA bug, found and…");
  });

  it("leaves a title that fits as it is", () => {
    expect(measureTitle("Writing a lock-free queue in Rust")).toMatchObject({ length: 33, over: false, shown: "Writing a lock-free queue in Rust" });
  });

  it("counts an opening against the search description's limit", () => {
    expect(measureOpening("x ".repeat(100)).over).toBe(true);
    expect(measureOpening("Short.").over).toBe(false);
  });
});

describe("the TL;DR", () => {
  it("reads one line and up to three bullets", () => {
    const tldr = parseTldr('ONE: "A queue without locks, and the bug that breaks it."\nTHREE: - Build it\nTHREE: Find the ABA bug\nTHREE: Fix it with tags\nTHREE: one too many');
    expect(tldr).toEqual({ oneLine: "A queue without locks, and the bug that breaks it.", bullets: ["Build it", "Find the ABA bug", "Fix it with tags"] });
  });

  it("is nothing without the one-line summary", () => {
    expect(parseTldr("THREE: a\nTHREE: b")).toBeNull();
  });

  it("becomes a callout with the one line first", () => {
    expect(tldrCallout({ oneLine: "Short.", bullets: ["a", "b"] })).toBe(':::callout note "TL;DR"\nShort.\n\n- a\n- b\n:::');
    expect(tldrCallout({ oneLine: "Short.", bullets: [] })).toBe(':::callout note "TL;DR"\nShort.\n:::');
  });
});

describe("slugFollowing", () => {
  const base = { previousTitle: "Queues", newTitle: "Writing a lock-free queue in Rust", slug: "queues", mayChange: true, taken: new Set<string>() };
  it("follows the new title while the slug is what the old title made", () => {
    expect(slugFollowing(base)).toBe("writing-a-lock-free-queue-in-rust");
  });
  it("follows when the slug is still empty", () => {
    expect(slugFollowing({ ...base, slug: "" })).toBe("writing-a-lock-free-queue-in-rust");
  });
  it("keeps a slug the author typed", () => {
    expect(slugFollowing({ ...base, slug: "my-queue" })).toBeNull();
  });
  it("keeps a published address", () => {
    expect(slugFollowing({ ...base, mayChange: false })).toBeNull();
  });
  it("avoids another document's address", () => {
    expect(slugFollowing({ ...base, taken: new Set(["writing-a-lock-free-queue-in-rust"]) })).toBe("writing-a-lock-free-queue-in-rust-2");
  });
});
