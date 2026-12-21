import { describe, expect, it } from "vitest";
import type { CommentOut } from "./api";
import { commentCount, groupThreads } from "./comments";

const comment = (id: string, parent: string | null = null): CommentOut => ({ id, name: id, body: id, html: `<p>${id}</p>`, date: "2026-12-21", parent_id: parent, by_owner: false, held: false });

describe("groupThreads", () => {
  it("puts each reply under its top-level comment, in order", () => {
    const threads = groupThreads([comment("a"), comment("b"), comment("a1", "a"), comment("a2", "a"), comment("b1", "b")]);
    expect(threads.map((t) => [t.comment.id, t.replies.map((r) => r.id)])).toEqual([
      ["a", ["a1", "a2"]],
      ["b", ["b1"]],
    ]);
  });

  it("shows a reply whose parent is gone as a comment of its own", () => {
    const threads = groupThreads([comment("x", "deleted"), comment("a")]);
    expect(threads.map((t) => t.comment.id)).toEqual(["x", "a"]);
  });
});

describe("commentCount", () => {
  it("counts comments and replies apart", () => {
    expect(commentCount([comment("a")])).toBe("1 comment");
    expect(commentCount([comment("a"), comment("b"), comment("a1", "a")])).toBe("2 comments, 1 reply");
    expect(commentCount([comment("a"), comment("a1", "a"), comment("a2", "a")])).toBe("1 comment, 2 replies");
  });
});
