import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { dropSlots, moveSection, neighbourSlot, sectionAt } from "./outline";
import { h, p, testDoc, text } from "./testing";

// intro, then: A (h2) [a1], B (h2) [b1, b1x (h3) [b1y]], C (h2) [c1]
const doc = testDoc([p(text("intro")), h(2, "A"), p(text("a1")), h(2, "B"), p(text("b1")), h(3, "B1"), p(text("b1y")), h(2, "C"), p(text("c1"))]);

const posOf = (title: string) => {
  let found = -1;
  doc.forEach((node, offset) => {
    if (node.type.name === "heading" && node.textContent === title) found = offset;
  });
  return found;
};
const titles = (state: EditorState) => {
  const out: string[] = [];
  state.doc.forEach((node) => out.push(node.textContent));
  return out;
};

describe("sectionAt", () => {
  it("takes the heading's paragraphs and its deeper headings with it", () => {
    const section = sectionAt(doc, posOf("B"));
    expect(section?.blocks).toBe(4);
    expect(doc.textBetween(section!.from, section!.to, "|")).toBe("B|b1|B1|b1y");
  });

  it("ends a deeper heading's section at the next heading of its level or higher", () => {
    expect(sectionAt(doc, posOf("B1"))?.blocks).toBe(2);
  });

  it("is null where there is no heading", () => {
    expect(sectionAt(doc, 0)).toBeNull();
  });
});

describe("moveSection", () => {
  const state = () => EditorState.create({ doc });

  it("moves a section with everything under it in one transaction", () => {
    const section = sectionAt(doc, posOf("B"))!;
    const next = state().apply(moveSection(state().tr, section, dropSlots(doc, section).at(-1)!));
    expect(titles(next)).toEqual(["intro", "A", "a1", "C", "c1", "B", "b1", "B1", "b1y"]);
  });

  it("moves a section up in front of an earlier heading", () => {
    const section = sectionAt(doc, posOf("C"))!;
    const next = state().apply(moveSection(state().tr, section, posOf("A")));
    expect(titles(next)).toEqual(["intro", "C", "c1", "A", "a1", "B", "b1", "B1", "b1y"]);
  });

  it("does nothing when dropped inside itself", () => {
    const section = sectionAt(doc, posOf("B"))!;
    expect(moveSection(state().tr, section, posOf("B1")).docChanged).toBe(false);
  });
});

describe("neighbourSlot", () => {
  it("steps over the neighbour of the same level, down and up", () => {
    const b = sectionAt(doc, posOf("B"))!;
    expect(neighbourSlot(doc, b, "up")).toBe(posOf("A"));
    expect(neighbourSlot(doc, b, "down")).toBe(doc.content.size);
  });

  it("stops at the first and last section", () => {
    expect(neighbourSlot(doc, sectionAt(doc, posOf("A"))!, "up")).toBeNull();
    expect(neighbourSlot(doc, sectionAt(doc, posOf("C"))!, "down")).toBeNull();
  });

  it("does not leave the parent section", () => {
    const only = sectionAt(doc, posOf("B1"))!;
    expect(neighbourSlot(doc, only, "up")).toBeNull();
    expect(neighbourSlot(doc, only, "down")).toBeNull();
  });
});
