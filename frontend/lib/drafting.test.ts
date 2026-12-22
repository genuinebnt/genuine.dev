import { describe, expect, it } from "vitest";
import { aboutWords, liveTail, marksOf, minutesLeft, type Job, type Part, type Section } from "./drafting";

const section = (state: Section["state"], note: string | null = null): Section => ({ title: "S", about: "", blocks: [], state, words: 500, note });
const part = (...sections: Section[]): Part => ({ title: "P", promise: "", slug: null, sections });

function job(parts: Part[], more: Partial<Job> = {}): Job {
  return { words_per_section: 500, parts, stop_after: null, started_at: "2026-12-22T10:00:00Z", ...more } as Job;
}

describe("drafting", () => {
  it("says a plan's size in round words", () => {
    expect(aboutWords(job([part(section("waiting"), section("waiting"), section("waiting"))]))).toBe("about 1,500 words");
  });

  it("counts the marks left in finished sections only", () => {
    expect(marksOf(part(section("done", "2 to check"), section("failed", "3 to check"), section("done")))).toBe(2);
  });

  it("estimates the time left from the pace of the sections this run writes", () => {
    const parts = [part(section("done"), section("waiting")), part(section("waiting"), section("waiting"))];
    const tenMinutesIn = Date.parse("2026-12-22T10:10:00Z");
    expect(minutesLeft(job(parts), tenMinutesIn)).toBe(30);
    expect(minutesLeft(job(parts, { stop_after: 1 }), tenMinutesIn)).toBe(10);
    expect(minutesLeft(job([part(section("waiting"))]), tenMinutesIn)).toBeNull();
  });

  it("shows the words being written and names what is being drawn", () => {
    expect(liveTail("## Title\n\nA **log** comes first.")).toBe("A log comes first.");
    expect(liveTail("Then the pages.\n\n<svg viewBox=\"0 0 1 1\">\n<rect/>")).toBe("Then the pages. Drawing a figure…");
    expect(liveTail("```rust\nfn main() {}")).toBe("Writing code…");
    expect(liveTail("```\nx\n```\nDone.")).toBe("Done.");
  });
});
