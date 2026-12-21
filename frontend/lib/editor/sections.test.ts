import { describe, expect, it } from "vitest";
import { transitionInstruction, transitionPlan } from "./sections";
import { h, p, testDoc, text } from "./testing";

const doc = testDoc([p(text("Intro.")), h(2, "Atomics"), p(text("About atomics.")), h(2, "ABA"), p(text("About ABA."))]);
const atomicsAt = doc.child(0).nodeSize;
const abaAt = atomicsAt + doc.child(1).nodeSize + doc.child(2).nodeSize;

describe("transitionPlan", () => {
  it("bridges from the section before a heading the caret is in", () => {
    expect(transitionPlan(doc, abaAt + 2, abaAt + 2)).toEqual({ insertAt: abaAt, previous: "Atomics", next: "ABA" });
  });

  it("calls the part before the first heading the opening", () => {
    expect(transitionPlan(doc, atomicsAt + 2, atomicsAt + 2)).toEqual({ insertAt: atomicsAt, previous: "the opening", next: "Atomics" });
  });

  it("bridges the two sections a selection spans, from the one it starts in to the heading it reaches", () => {
    expect(transitionPlan(doc, atomicsAt + 5, abaAt + 3)).toEqual({ insertAt: abaAt, previous: "Atomics", next: "ABA" });
  });

  it("has no bridge to write inside one section or in a paragraph with the caret", () => {
    expect(transitionPlan(doc, atomicsAt + doc.child(1).nodeSize + 2, atomicsAt + doc.child(1).nodeSize + 6)).toBeNull();
    expect(transitionPlan(doc, 3, 3)).toBeNull();
  });

  it("words the instruction with both section names", () => {
    expect(transitionInstruction({ insertAt: 0, previous: "Atomics", next: "ABA" })).toContain("“Atomics” into the section “ABA”");
  });
});
