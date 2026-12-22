import { describe, expect, it } from "vitest";
import { cutBetween, droppedSentences, onPage, placeFor } from "./cuttings";
import { h, p, testDoc, text } from "./testing";

const LOCK = "The first version of this used a spin lock and it was faster than I expected until threads outnumbered cores.";
const DUMMY = "Head always points at a node whose value has already been taken, so an empty queue still has one node.";
const HISTORY = "The paper comes from 1996, and its authors compared several algorithms on a machine with twelve processors.";
const code = (source: string) => ({ type: "codeBlock", attrs: { language: "rust" }, content: [text(source)] });
const words = (doc: ReturnType<typeof testDoc>, after: ReturnType<typeof testDoc>) => cutBetween(doc, after).map((cut) => cut.blocks.map((block) => block.textContent));

describe("cutBetween", () => {
  const before = testDoc([p(text("Intro.")), h(2, "The queue"), p(text(DUMMY)), p(text(LOCK)), h(2, "History"), p(text(HISTORY))]);

  it("keeps a deleted paragraph with its section and the block it followed", () => {
    const after = testDoc([p(text("Intro.")), h(2, "The queue"), p(text(DUMMY)), h(2, "History"), p(text(HISTORY))]);
    const [cut, ...rest] = cutBetween(before, after);
    expect(rest).toEqual([]);
    expect(cut.blocks.map((block) => block.textContent)).toEqual([LOCK]);
    expect(cut).toMatchObject({ section: "The queue", after: DUMMY.slice(0, 120) });
  });

  it("keeps a deleted section as one cutting, heading included", () => {
    const after = testDoc([p(text("Intro.")), h(2, "History"), p(text(HISTORY))]);
    expect(words(before, after)).toEqual([["The queue", DUMMY, LOCK]]);
  });

  it("ignores a short paragraph, but keeps short code", () => {
    const with_ = testDoc([p(text("Short line.")), code("let x = 1;"), p(text(LOCK))]);
    expect(words(with_, testDoc([p(text(LOCK))]))).toEqual([["Short line.", "let x = 1;"]]);
    expect(words(testDoc([p(text("Short line.")), p(text(LOCK))]), testDoc([p(text(LOCK))]))).toEqual([]);
  });

  it("does not take an edit, a move, a split or a new style for a cut", () => {
    const start = testDoc([p(text(LOCK)), p(text(DUMMY)), p(text(HISTORY))]);
    expect(words(start, testDoc([p(text(LOCK.replace("faster", "slower"))), p(text(DUMMY)), p(text(HISTORY))]))).toEqual([]);
    expect(words(start, testDoc([p(text(DUMMY)), p(text(HISTORY)), p(text(LOCK))]))).toEqual([]);
    expect(words(start, testDoc([p(text(LOCK.slice(0, 50))), p(text(LOCK.slice(50))), p(text(DUMMY)), p(text(HISTORY))]))).toEqual([]);
    expect(words(start, testDoc([{ type: "blockquote", content: [p(text(LOCK))] }, p(text(DUMMY)), p(text(HISTORY))]))).toEqual([]);
  });

  it("finds the paragraph in the middle of a deletion that joined its neighbours", () => {
    const start = testDoc([p(text(LOCK)), p(text(DUMMY)), p(text(HISTORY))]);
    expect(words(start, testDoc([p(text(LOCK.slice(0, 60) + HISTORY.slice(40)))]))).toEqual([[DUMMY]]);
  });
});

describe("onPage", () => {
  it("is true once every block is on the page again, also inside a longer paragraph", () => {
    const blocks = [testDoc([p(text(LOCK))]).child(0)];
    expect(onPage(testDoc([p(text(DUMMY))]))(blocks)).toBe(false);
    expect(onPage(testDoc([p(text(`${DUMMY} ${LOCK}`))]))(blocks)).toBe(true);
  });
});

describe("placeFor", () => {
  const doc = testDoc([p(text("Intro.")), h(2, "The queue"), p(text(DUMMY)), p(text("End of it.")), h(2, "History")]);
  const at = (index: number) => {
    let pos = 0;
    for (let i = 0; i < index; i++) pos += doc.child(i).nodeSize;
    return pos;
  };

  it("goes after the block it followed, else to the end of its section", () => {
    expect(placeFor(doc, { section: "The queue", after: DUMMY })).toBe(at(3));
    expect(placeFor(doc, { section: "The queue", after: "Rewritten since." })).toBe(at(4));
    expect(placeFor(doc, { section: "", after: "" })).toBe(0);
  });

  it("follows its neighbour when the heading was renamed, and has no place when both are gone", () => {
    expect(placeFor(doc, { section: "Old name", after: DUMMY })).toBe(at(3));
    expect(placeFor(doc, { section: "Old name", after: "Gone too." })).toBeNull();
  });
});

describe("droppedSentences", () => {
  it("returns only the sentences the shorter text left out", () => {
    const { content } = testDoc([p(text(`${DUMMY} ${LOCK} It works.`))]).child(0);
    const dropped = droppedSentences(content, "Head points at a node whose value has been taken, so an empty queue still has one node. It works.");
    expect(dropped.map(({ from, to }) => content.textBetween(from, to).trim())).toEqual([LOCK]);
  });
});
