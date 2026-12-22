import { describe, expect, it } from "vitest";
import { aboutWords, awaitsTheRest, draftingStatus, liveTail, marksOf, minutesLeft, type Job, type Part, type Section } from "./drafting";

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

  it("draws a job being written with the words under the section in hand, and only that part opened", () => {
    const parts = [part(section("done"), section("writing")), part(section("waiting"))];
    const live = { part: 0, position: 1, since: "2026-12-22T10:00:00Z", heard_at: "2026-12-22T10:00:05Z", text: "The log comes first.", reading: null };
    const status = draftingStatus(job(parts, { state: "writing", title: "Logs", live }), Date.parse("2026-12-22T10:00:41Z"));
    expect(status).toMatchObject({ state: "working", doing: "Writing “Logs”" });
    expect(status.steps.map((step) => [step.state, step.folded])).toEqual([["running", false], ["queued", true]]);
    expect(status.steps[0].steps?.[1]).toMatchObject({ state: "running", note: "writing · 41 s", live: "The log comes first." });
    const reading = { ...live, text: "", reading: "Reading sqlite.org" };
    const before = draftingStatus(job(parts, { state: "writing", title: "Logs", live: reading }), Date.parse("2026-12-22T10:00:41Z"));
    expect(before.steps[0].steps?.[1]).toMatchObject({ note: "reading · 41 s", live: "Reading sqlite.org" });
  });

  it("says when a paused job goes on, and knows one that waits to be asked for the rest", () => {
    const parts = [part(section("done")), part(section("waiting"))];
    const paused = job(parts, { state: "paused", resume_at: "2026-12-22T10:05:00Z", pause_reason: "The model's limit was reached." });
    expect(draftingStatus(paused, 0).wait).toEqual({ why: "rate_limit", resumesAt: Date.parse("2026-12-22T10:05:00Z"), detail: "The model's limit was reached. Everything written so far is saved." });
    expect(awaitsTheRest(paused)).toBe(false);
    expect(awaitsTheRest(job(parts, { stop_after: 1 }))).toBe(true);
  });
});
