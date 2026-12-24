import { describe, expect, it } from "vitest";
import { emptyPosts } from "./emptyPosts";
import { DEFAULT_QUERY } from "./writing";

describe("emptyPosts", () => {
  it("names the reader's own list when that is all they asked for, in any order", () => {
    expect(emptyPosts(9, { ...DEFAULT_QUERY, state: "saved", sort: "oldest" }).title).toBe("Nothing saved yet");
    expect(emptyPosts(9, { ...DEFAULT_QUERY, state: "saved", topic: "systems" })).toMatchObject({
      title: "No posts match these filters",
      query: "posts WHERE topic = 'systems' AND saved",
    });
  });

  it("writes what was searched for as SQL would take it", () => {
    expect(emptyPosts(9, { ...DEFAULT_QUERY, q: "won't", length: "long" }).query).toBe("posts WHERE title ILIKE '%won''t%' AND minutes >= 15");
  });
});
