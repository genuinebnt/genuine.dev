import { describe, expect, it } from "vitest";
import type { ReviewComment } from "./authorTools";
import { groupComments, sectionOf, triageSummary } from "./reviewTriage";

const comment = (id: string, author: string, anchor: string, from_owner = false): ReviewComment => ({ id, author, anchor, body: `from ${author}`, from_owner, resolved: false, created_at: `2026-12-2${id}T10:00:00Z` });
const draft = "Intro text here.\n\n## Timeline\n\nThe pin was taken at noon.\n\n## Cause\n\nA grace period is the wait\nbefore a node is freed.\n";

describe("sectionOf", () => {
  it("names the heading above the quote, across a line break", () => {
    expect(sectionOf(draft, "a grace period is the wait before a node")).toBe("Cause");
    expect(sectionOf(draft, "The pin was taken")).toBe("Timeline");
    expect(sectionOf(draft, "Intro text")).toBe("Opening");
  });
  it("is null for words that are gone and for no quote", () => {
    expect(sectionOf(draft, "never written")).toBeNull();
    expect(sectionOf(draft, "")).toBeNull();
  });
});

describe("groupComments", () => {
  const comments = [comment("1", "Priya", "grace period"), comment("2", "Marcus", "grace period is the wait"), comment("3", "Priya", "pin was taken"), comment("4", "Marcus", ""), comment("5", "Priya", "deleted text"), comment("6", "me", "grace period", true)];

  it("groups by passage in the draft's order, whole-draft first and vanished quotes last, leaving the owner's replies out", () => {
    const groups = groupComments("passage", comments, draft);
    expect(groups.map((group) => `${group.title}:${group.comments.length}`)).toEqual(["The whole draft:1", "Timeline:1", "Cause:2", "Elsewhere:1"]);
    expect(groups[2].subtitle).toBe("2 comments · Priya, Marcus");
  });

  it("groups by reviewer, busiest first", () => {
    expect(groupComments("reviewer", comments, draft).map((group) => `${group.title}:${group.comments.length}`)).toEqual(["Priya:3", "Marcus:2"]);
  });

  it("counts reviewers' comments only", () => {
    expect(triageSummary(comments)).toBe("5 comments from 2 reviewers");
  });
});
