import { EditorState, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { duplicateItem, moveItem } from "./listItems";
import { p, testDoc, text } from "./testing";

const item = (words: string, ...inside: object[]) => ({ type: "listItem", content: [p(text(words)), ...inside] });
const list = (...items: object[]) => ({ type: "bulletList", content: items });

/** The document with the caret one letter into `words`. */
function at(words: string, ...content: object[]): EditorState {
  const doc = testDoc(content);
  let pos = 0;
  doc.descendants((node, start) => void (node.isText && node.text === words && (pos = start + 1)));
  return EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
}

/** What a command makes of the state: the words in order, `*` where the caret is. */
function run(state: EditorState, act: (state: EditorState, tr: EditorState["tr"]) => boolean) {
  const { tr } = state;
  const took = act(state, tr);
  tr.insertText("*");
  const words: string[] = [];
  tr.doc.descendants((node) => void (node.isText && words.push(node.text ?? "")));
  return { took, words: words.join(" ") };
}
const up = (state: EditorState, tr: EditorState["tr"]) => moveItem(state, tr, -1);
const down = (state: EditorState, tr: EditorState["tr"]) => moveItem(state, tr, 1);

describe("moving a list item", () => {
  it("swaps it with its neighbour and keeps the caret in it", () => {
    expect(run(at("bb", list(item("aa"), item("bb"), item("cc"))), up)).toEqual({ took: true, words: "b*b aa cc" });
    expect(run(at("bb", list(item("aa"), item("bb"), item("cc"))), down)).toEqual({ took: true, words: "aa cc b*b" });
  });

  it("takes what is nested under it along, and moves a nested item within its own list", () => {
    const nested = () => list(item("aa"), item("bb", list(item("xx"), item("yy"))));
    expect(run(at("bb", nested()), up).words).toBe("b*b xx yy aa");
    expect(run(at("yy", nested()), up).words).toBe("aa bb y*y xx");
  });

  it("stays put at either end instead of moving the whole list", () => {
    expect(run(at("aa", p(text("before")), list(item("aa"), item("bb"))), up)).toEqual({ took: true, words: "before a*a bb" });
  });

  it("leaves an only item, and text outside a list, to whole-block editing", () => {
    expect(run(at("aa", list(item("aa"))), up).took).toBe(false);
    expect(run(at("aa", p(text("aa"))), down).took).toBe(false);
  });
});

it("duplicates a list item below itself, with the caret in the copy", () => {
  expect(run(at("aa", list(item("aa"), item("bb"))), duplicateItem)).toEqual({ took: true, words: "aa a*a bb" });
});
