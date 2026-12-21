import { describe, expect, it } from "vitest";
import type { ReviewComment } from "./authorTools";
import { parseThemes, replyMaterial, themeChip, themeRequest } from "./reviewThemes";

const comment = (id: string, author: string, body: string, extra: Partial<ReviewComment> = {}): ReviewComment => ({ id, author, body, anchor: "", from_owner: false, resolved: false, created_at: "2026-12-21T10:00:00Z", ...extra });
const comments = [comment("a", "Priya", "lost at grace period"), comment("b", "Marcus", "is a grace period one epoch?"), comment("c", "Marcus", "cut the tab"), comment("d", "Priya", "keep the tab"), comment("o", "Me", "thanks", { from_owner: true })];

describe("parseThemes", () => {
  it("keeps a valid grouping and puts what the model left out under Other", () => {
    const answer = JSON.stringify([{ title: "Epochs lose people", ids: ["a", "b"], fix: "Define it first.", conflict: false }]);
    const themes = parseThemes(answer, comments)!;
    expect(themes[0]).toMatchObject({ title: "Epochs lose people", ids: ["a", "b"], fix: "Define it first." });
    expect(themes.at(-1)).toMatchObject({ title: "Other", ids: ["c", "d"] });
  });

  it("drops invented ids, the owner's own replies and an id placed twice", () => {
    const answer = JSON.stringify([
      { title: "One", ids: ["a", "zzz", "o"], fix: "", conflict: false },
      { title: "Two", ids: ["a", "b", "c", "d"], fix: "", conflict: false },
    ]);
    const themes = parseThemes(answer, comments)!;
    expect(themes.map((theme) => theme.ids)).toEqual([["b", "c", "d"], ["a"]]);
  });

  it("accepts a conflict only between two reviewers and then proposes no fix", () => {
    const answer = JSON.stringify([
      { title: "The tab", ids: ["c", "d"], fix: "Remove it.", conflict: true },
      { title: "Alone", ids: ["a"], fix: "x", conflict: true },
    ]);
    const themes = parseThemes(answer, comments)!;
    const tab = themes.find((theme) => theme.title === "The tab")!;
    expect(tab).toMatchObject({ conflict: true, fix: "" });
    expect(themes.find((theme) => theme.title === "Alone")!.conflict).toBe(false);
    expect(themes[0].title).toBe("The tab");
  });

  it("says unreadable for an answer that is not a list", () => {
    expect(parseThemes("I think the comments are fine", comments)).toBeNull();
  });
});

describe("themeRequest", () => {
  it("sends only the reviewers' comments, each with its section", () => {
    const request = themeRequest([comment("a", "Priya", "lost", { anchor: "grace period" }), comments[4]], "# Intro\n\n## Epochs\n\nA grace period is short.", "Choosing a reclaimer");
    const sent = JSON.parse(request.selection) as { id: string; section: string }[];
    expect(sent).toEqual([{ id: "a", author: "Priya", section: "Epochs", text: "lost" }]);
    expect(request.text_only).toBe(true);
  });
});

describe("themeChip and replyMaterial", () => {
  it("counts comments and distinct reviewers", () => {
    expect(themeChip({ title: "t", ids: ["a", "b", "c"], fix: "", conflict: false }, comments)).toBe("3 comments · 2 reviewers");
  });
  it("names the quoted passage when the comment has one", () => {
    expect(replyMaterial(comment("a", "P", "lost", { anchor: "grace period" }))).toBe('On the passage "grace period": lost');
    expect(replyMaterial(comment("a", "P", "lost"))).toBe("lost");
  });
});
