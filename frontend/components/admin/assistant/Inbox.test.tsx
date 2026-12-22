import { describe, expect, it } from "vitest";
import { kindOf, rowsOf, sourceWords, subjectOf } from "../../../lib/agent/inbox";

describe("the inbox rows", () => {
  it("names the kind from the tool and the subject from its arguments", () => {
    expect(kindOf("docs.replace_text")).toBe("edit");
    expect(kindOf("settings.set_theme")).toBe("setting");
    expect(kindOf("ideas.add")).toBe("ideas");
    expect(subjectOf({ slug: "wal-deep-dive", quote: "x" })).toBe("wal-deep-dive");
    expect(subjectOf({ enabled: true })).toBe("");
  });

  it("words each waiting change the way the chat's Allow card does", () => {
    const [row] = rowsOf([{ run: "r1", call: "c1", tool: "grammar.add_word", args: { word: "Kubernetes" }, asked_at: "2026-12-20T03:00:00Z" }]);
    expect(row.kind).toBe("setting");
    expect(row.words).toMatchObject({ title: "Add a word to the dictionary", detail: "Word: Kubernetes" });
  });

  it("carries why a change is out of date so only Discard is offered", () => {
    const [row] = rowsOf([
      { run: "r1", call: "c1", tool: "docs.replace_text", args: { slug: "wal" }, asked_at: "2026-12-20T03:00:00Z", out_of_date: "the passage is no longer in the draft" },
    ]);
    expect(row.out_of_date).toBe("the passage is no longer in the draft");
  });

  it("carries that an edit to a live post is staged, not saved, so the button says so", () => {
    const [row] = rowsOf([
      { run: "r1", call: "c1", tool: "docs.replace_text", args: { slug: "wal" }, asked_at: "2026-12-20T03:00:00Z", stages: true, routine: "Monday check" },
    ]);
    expect(row.stages).toBe(true);
    expect(row.routine).toBe("Monday check");
  });
  it("keeps a stored proposal's id and says where it was left from", () => {
    const [row] = rowsOf([
      { run: "p1", call: "proposal:p1", tool: "docs.replace_text", args: { slug: "wal" }, asked_at: "2026-12-20T03:00:00Z", proposal: { id: "p1", source: "background" } },
    ]);
    expect(row.proposal).toEqual({ id: "p1", source: "background" });
    expect(sourceWords("background")).toBe("left by a background run");
    expect(sourceWords("chat")).toBe("");
  });

  it("shows a suggestion left on publish as a link, saying which words go where", () => {
    const [row] = rowsOf([
      { run: "p1", call: "proposal:p1", tool: "docs.replace_text", args: { slug: "atomics", quote: "hazard pointers", replacement: "[[hazard|hazard pointers]]" }, asked_at: "2026-12-22T03:00:00Z", stages: true, proposal: { id: "p1", source: "publishing" } },
    ]);
    expect(row.kind).toBe("links");
    expect(row.words).toMatchObject({ title: "Link “hazard pointers” to hazard", detail: "hazard pointers\n→ [[hazard|hazard pointers]]" });
  });
});
