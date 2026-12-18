import { describe, expect, it } from "vitest";
import { blockRangeAt, blockTargetAt, caretKind, insertTargetAt } from "./composeTargets";
import { h, p, testDoc, text } from "./testing";

const code = { type: "codeBlock", attrs: { language: "rust" }, content: [text("fn main() {}")] };
const list = { type: "bulletList", content: [{ type: "listItem", content: [p(text("one"))] }] };

describe("caretKind", () => {
  const doc = testDoc([h(2, "Setup"), p(text("Some prose.")), p(), code, list]);
  const at = (needle: string) => {
    let found = -1;
    doc.descendants((node, pos) => {
      if (found < 0 && node.isText && node.text?.includes(needle)) found = pos + 1;
    });
    return found;
  };

  it("tells prose, headings, code and lists apart", () => {
    expect(caretKind(doc, at("Setup"))).toBe("heading");
    expect(caretKind(doc, at("prose"))).toBe("paragraph");
    expect(caretKind(doc, at("fn main"))).toBe("code");
    expect(caretKind(doc, at("one"))).toBe("list");
  });

  it("calls an empty paragraph an empty line", () => {
    const empty = testDoc([p(text("Above")), p()]);
    expect(caretKind(empty, empty.content.size - 1)).toBe("empty");
  });
});

describe("insertTargetAt", () => {
  it("replaces an empty line with the answer", () => {
    const doc = testDoc([p(text("Above")), p()]);
    const empty = doc.child(0).nodeSize;
    expect(insertTargetAt(doc, empty + 1)).toEqual({ mode: "insert", from: empty, to: doc.content.size });
  });

  it("inserts after the block when the caret is in text", () => {
    const doc = testDoc([p(text("First")), p(text("Second"))]);
    const first = doc.child(0).nodeSize;
    expect(insertTargetAt(doc, 3)).toEqual({ mode: "insert", from: first, to: first });
  });
});

describe("blockTargetAt", () => {
  it("covers the whole top-level block even when the caret is inside a list item", () => {
    const doc = testDoc([p(text("Lead")), list]);
    const start = doc.child(0).nodeSize;
    const target = blockTargetAt(doc, start + 4);
    expect(target).toEqual({ mode: "replace", from: start, to: doc.content.size });
    expect(blockRangeAt(doc, start + 4)).toEqual({ from: start, to: doc.content.size });
  });
});
