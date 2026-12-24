import { AllSelection, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { selectedPart } from "./selectedPart";
import { p, testDoc, text } from "./testing";

const code = (source: string) => ({ type: "codeBlock", attrs: { language: "rust" }, content: [text(source)] });
const HUNDRED = Array.from({ length: 100 }, (_, at) => `word${at}`).join(" ");
const doc = testDoc([p(text(HUNDRED)), code("let a = 1;\n\nlet b = 2;"), p(text("The end of it."))]);
const from = (start: number, end: number) => ({ doc, selection: TextSelection.create(doc, start, end) });
const afterCode = doc.child(0).nodeSize + doc.child(1).nodeSize;

describe("selectedPart", () => {
  it("is nothing without a selection, and without words in it", () => {
    expect(selectedPart(from(1, 1), 11)).toBeNull();
    expect(selectedPart(from(doc.child(0).nodeSize + 1, doc.child(0).nodeSize + 8), 11)).toBeNull();
  });

  it("counts the words of a paragraph at the pace of the whole", () => {
    expect(selectedPart(from(1, 1 + HUNDRED.length), 11)).toEqual({ words: 100, time: "30 sec" });
  });

  it("adds the look at a listing, two seconds a line", () => {
    expect(selectedPart(from(1, afterCode + 4), 11)).toEqual({ words: 101, time: "35 sec" });
  });

  it("takes as long as the whole when everything is selected", () => {
    expect(selectedPart({ doc, selection: new AllSelection(doc) }, 11)).toEqual({ words: 104, time: "11 min" });
  });
});
