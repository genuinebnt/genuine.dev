import { describe, expect, it } from "vitest";
import { draftAsContext, type OpenDraft } from "./draftContext";

const draft: OpenDraft = { title: "Locks", body: "First.\n\nSecond.", slug: "locks", status: "draft", kind: "post", place: null };

describe("draftAsContext", () => {
  it("names the post by slug and status so a tool that takes a slug has one", () => {
    const text = draftAsContext(draft);
    expect(text).toContain("slug: locks");
    expect(text).toContain("status: draft");
    expect(text.endsWith("First.\n\nSecond.")).toBe(true);
  });

  it("says the post is not saved yet when it has no slug", () => {
    expect(draftAsContext({ ...draft, slug: "" })).toContain("not saved yet");
  });

  it("gives the selection so that 'this' means something", () => {
    const text = draftAsContext({ ...draft, place: { selected: "Second.", block: "Second.", blockNumber: 2, blockCount: 2 } });
    expect(text).toContain('Selected (in block 2 of 2): "Second."');
  });

  it("gives the block a caret is in when nothing is selected", () => {
    const text = draftAsContext({ ...draft, place: { selected: "", block: "First.", blockNumber: 1, blockCount: 2 } });
    expect(text).toContain('Cursor is in block 1 of 2: "First."');
  });

  it("cuts a long selection but keeps the whole draft", () => {
    const long = "word ".repeat(1000);
    const text = draftAsContext({ ...draft, body: long, place: { selected: long, block: long, blockNumber: 1, blockCount: 1 } });
    expect(text).toContain("…");
    expect(text.endsWith(long)).toBe(true);
  });
});
