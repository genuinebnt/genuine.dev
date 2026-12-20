import { describe, expect, it } from "vitest";
import { editedLine, itemKey, type Edited } from "./edited";

const edited = (changes: number): Edited => ({ target_kind: "document", target_id: "wal", changes, last_at: "2026-12-20T10:00:00Z", entries: [] });

describe("editedLine", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  it("says when and how many, agreeing with the count", () => {
    expect(editedLine(edited(3), now)).toBe("edited 2 h ago · 3 changes");
    expect(editedLine(edited(1), now)).toBe("edited 2 h ago · 1 change");
  });
  it("keys an item by kind and id so a post and a series of one name stay apart", () => {
    expect(itemKey("document", "rust")).not.toBe(itemKey("series", "rust"));
  });
});
