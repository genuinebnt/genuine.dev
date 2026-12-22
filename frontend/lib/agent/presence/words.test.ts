import { describe, expect, it } from "vitest";
import { announcementOf, bannerOf, changeSentence, stopWords, type Phase } from "./words";

const presses = (phase: Phase) => bannerOf(phase).buttons.map((button) => button.press);

describe("the banner", () => {
  it("offers Undo run only once the run has changed something, and keeps Pause and Stop where they are", () => {
    expect(presses({ kind: "working", changes: 0, doing: "Reading your draft" })).toEqual(["pause", "stop"]);
    expect(presses({ kind: "working", changes: 1, doing: "Opening Outline" })).toEqual(["pause", "stop", "undo"]);
  });

  it("says it is editing only after a change landed", () => {
    expect(bannerOf({ kind: "working", changes: 0, doing: "Thinking" }).head).toBe("Assistant is working");
    expect(bannerOf({ kind: "working", changes: 2, doing: "Thinking" }).head).toBe("Assistant is editing");
    expect(bannerOf({ kind: "working", changes: 2, doing: "Thinking", batch: 12 })).toMatchObject({ head: "Applying 12 changes", detail: "one highlight" });
  });

  it("counts the changes a pause stopped between, and says where the owner is typing", () => {
    expect(bannerOf({ kind: "paused", by: "you", changes: 2, queued: 3 }).detail).toBe("after 2 of 5 changes");
    expect(bannerOf({ kind: "paused", by: "typing", changes: 1, queued: 0, where: "¶ 14" }).detail).toBe("you are typing in ¶ 14");
  });

  it("has no buttons while it undoes, and offers Show for the block it left alone", () => {
    expect(presses({ kind: "undoing", run: 4, at: 1, of: 3 })).toEqual([]);
    const partial: Phase = { kind: "partial", run: 4, done: 2, of: 3, kept: { block: 14 }, why: "" };
    expect(bannerOf(partial)).toMatchObject({ head: "Undid 2 of 3", detail: "kept ¶ 14, you edited it" });
    expect(presses(partial)).toEqual(["show", "redo", "dismiss"]);
    expect(announcementOf(partial)).toBe("Undid 2 of 3. Paragraph 14 kept because you edited it.");
  });

  it("names the rule that stopped a run", () => {
    expect(stopWords({ rule: "stagnation", pattern: { pattern: "repeated_call", tool: "docs.get", count: 3 } })).toBe("repeated the same step 3 times");
    expect(stopWords({ rule: "cost" })).toBe("reached this run's spending limit");
  });

  it("describes one change of the draft in words", () => {
    expect(changeSentence({ kind: "inserted", block: "aside", section: "Tagged pointers" })).toBe("Assistant inserted an aside in “Tagged pointers”.");
    expect(changeSentence({ kind: "removed", block: "paragraph", section: "Tagged pointers" })).toBe("Assistant removed a paragraph from “Tagged pointers”.");
  });
});
