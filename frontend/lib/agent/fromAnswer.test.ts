import { describe, expect, it } from "vitest";
import { ideaFrom } from "./fromAnswer";

describe("ideaFrom", () => {
  it("is named by the answer's first heading, and keeps the rest as its note", () => {
    expect(ideaFrom("What next?", "Here is one.\n\n## Tagged `pointers`\n\nWhy a counter helps.")).toMatchObject({ title: "Tagged pointers", note: "Here is one.\n\nWhy a counter helps." });
  });

  it("is named by the question when the answer has no heading, and is cut to what an idea holds", () => {
    const idea = ideaFrom("Which post is missing?\nThink hard.", "word ".repeat(400));
    expect(idea.title).toBe("Which post is missing?");
    expect(idea.note.length).toBeLessThanOrEqual(500);
    expect(idea.note.endsWith("word…")).toBe(true);
  });
});
