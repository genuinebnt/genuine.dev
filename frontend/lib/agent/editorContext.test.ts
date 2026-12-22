import { describe, expect, it } from "vitest";
import { draftText, editorContext, type EditorPlace, type OpenDraft } from "./editorContext";

const draft: OpenDraft = { slug: "locks", title: "Locks", status: "draft", kind: "post", summary: "", tags: "", seriesName: "", seriesPart: "", outside: () => false, markdown: () => "First.\n\nSecond." };
const caret: EditorPlace = { from: 3, to: 3, selected: "", block: "First.", blockNumber: 1, blockCount: 2 };
const selection: EditorPlace = { from: 9, to: 16, selected: "Second.", block: "Second.", blockNumber: 2, blockCount: 2 };

const sent = (place: EditorPlace | null) => editorContext(draft, () => place).map((item) => item.text());

describe("editorContext", () => {
  it("names the post by slug and status so a tool that takes a slug has one", () => {
    const text = draftText(draft);
    expect(text).toContain("Address: locks");
    expect(text).toContain("Status: draft");
    expect(text.endsWith("First.\n\nSecond.")).toBe(true);
  });

  it("says the post is not saved yet when it has no slug", () => {
    expect(draftText({ ...draft, slug: "" })).toContain("not saved yet");
  });

  it("gives the selection as its own item so that 'this' means something", () => {
    const [open, selected] = sent(selection);
    expect(selected).toContain("block 2 of 2");
    expect(selected).toContain("Second.");
    expect(open).not.toContain("Cursor is in");
  });

  it("says which block a caret is in when nothing is selected", () => {
    const items = sent(caret);
    expect(items).toHaveLength(1);
    expect(items[0]).toContain('Cursor is in block 1 of 2: "First."');
  });

  it("cuts a long selection but keeps the whole draft", () => {
    const long = "word ".repeat(1000);
    const [open, selected] = editorContext({ ...draft, markdown: () => long }, () => ({ ...selection, selected: long })).map((item) => item.text());
    expect(selected).toContain("…");
    expect(open.endsWith(long)).toBe(true);
  });
});
