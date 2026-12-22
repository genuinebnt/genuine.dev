import { describe, expect, it } from "vitest";
import { wordsOf } from "./reworded";

describe("wordsOf", () => {
  it("offers the words a draft change would write", () => {
    expect(wordsOf({ id: "c", tool: "docs.replace_text", args: { slug: "wal", quote: "old", replacement: "new" } })).toBe("new");
    expect(wordsOf({ id: "c", tool: "docs.append_text", args: { slug: "wal", markdown: "more" } })).toBe("more");
  });

  it("offers nothing for a deletion or for a change that is not words", () => {
    expect(wordsOf({ id: "c", tool: "docs.replace_text", args: { slug: "wal", quote: "old", replacement: "" } })).toBeNull();
    expect(wordsOf({ id: "c", tool: "docs.set_status", args: { slug: "wal", status: "published" } })).toBeNull();
  });
});
