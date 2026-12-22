import { describe, expect, it } from "vitest";
import { resolveElsewhere, type Parts } from "./elsewhereResolve";

const base: Parts = { title: "WAL", summary: "How a log protects a page.", body: "The log is written first.\n\nThen the page.\n\nLast words." };

describe("resolveElsewhere", () => {
  it("refreshes when the owner has typed nothing since the last load", () => {
    const theirs = { ...base, body: base.body.replace("Then the page.", "Then the data page.") };

    expect(resolveElsewhere(base, base, theirs)).toEqual({ kind: "refresh", parts: theirs, taken: 1 });
  });

  it("merges the assistant's edit with typing in another paragraph and keeps both", () => {
    const ours = { ...base, body: base.body.replace("Last words.", "Last words, mine.") };
    const theirs = { ...base, body: base.body.replace("The log is written first.", "The log is written before the page.") };

    const resolved = resolveElsewhere(base, ours, theirs);

    expect(resolved).toEqual({
      kind: "merged",
      parts: { ...base, body: "The log is written before the page.\n\nThen the page.\n\nLast words, mine." },
      taken: 1,
    });
  });

  it("takes the server's title when the owner left the title alone", () => {
    const ours = { ...base, body: `${base.body}\n\nAn afterword.` };
    const theirs = { ...base, title: "Write-ahead logging" };

    const resolved = resolveElsewhere(base, ours, theirs);

    expect(resolved.kind === "merged" && resolved.parts.title).toBe("Write-ahead logging");
  });

  it("leaves the choice to the owner when both changed the same paragraph", () => {
    const ours = { ...base, body: base.body.replace("Then the page.", "Then the page, mine.") };
    const theirs = { ...base, body: base.body.replace("Then the page.", "Then the data page.") };

    expect(resolveElsewhere(base, ours, theirs)).toEqual({ kind: "conflict" });
  });

  it("leaves the choice to the owner when both retitled the post differently", () => {
    const ours = { ...base, title: "Mine" };
    const theirs = { ...base, title: "Theirs" };

    expect(resolveElsewhere(base, ours, theirs)).toEqual({ kind: "conflict" });
  });
});
