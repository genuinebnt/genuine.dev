// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { UndoRedo } from "@tiptap/extensions";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";
import { registerSurface } from "../../lib/actions/surfaces";
import type { EditorSurface } from "../../lib/actions/editor";
import "../../lib/actions/registry";
import { keepsBrowserMenu } from "../../lib/editor/contextMenu";
import { schemaExtensions } from "../../lib/editor/schema";
import { h, p, text } from "../../lib/editor/testing";
import { turnTargets, type TurnTarget } from "../../lib/editor/turnTargets";
import { BlockCommands } from "./extensions/blockCommands";
import { turnBlock } from "./turnBlock";
import type { EditorSession } from "./useEditorSession";

const releases: (() => void)[] = [];
afterEach(() => releases.splice(0).forEach((release) => release()));

/** A real editor, registered as the surface the style and list actions run on. */
function open(...content: JSONContent[]) {
  const element = document.body.appendChild(document.createElement("div"));
  const editor = new Editor({ element, extensions: [...schemaExtensions(), BlockCommands, UndoRedo], content: { type: "doc", content } });
  releases.push(registerSurface("editor", () => ({ editor, layout: { view: "visual" }, preview: false }) as unknown as EditorSurface));
  releases.push(() => (editor.destroy(), element.remove()));
  return editor;
}

const item = (type: "listItem" | "taskItem", value: string): JSONContent => ({ type, content: [p(text(value))] });
const names = (editor: Editor) => editor.state.doc.content.content.map((node) => node.type.name);
/** Turns the second block, so a change that lands on the caret's block (the first) is caught. */
function turnSecond(editor: Editor, target: TurnTarget) {
  turnBlock(editor, null as unknown as EditorSession["renderer"], editor.state.doc.child(0).nodeSize, target);
  return editor.state.doc.child(1);
}

describe("turning a block into another from its menu", () => {
  it("restyles the block asked about, not the one holding the caret", () => {
    const editor = open(p(text("one")), p(text("two")));
    expect(turnSecond(editor, "h2").attrs.level).toBe(2);
    expect(names(editor).slice(0, 2)).toEqual(["paragraph", "heading"]);
  });

  it.each([
    ["bulletList", "listItem", "orderedList"],
    ["bulletList", "listItem", "taskList"],
    ["taskList", "taskItem", "bulletList"],
    ["orderedList", "listItem", "bulletList"],
  ] as const)("changes a %s of %ss into a %s and keeps its words", (from, itemType, to) => {
    const editor = open(p(text("one")), { type: from, content: [item(itemType, "a"), item(itemType, "b")] });
    const turned = turnSecond(editor, to);
    expect(turned.type.name).toBe(to);
    expect(turned.textContent).toBe("ab");
  });

  it("makes a list of a paragraph, and code of a heading", () => {
    expect(turnSecond(open(p(text("one")), p(text("two"))), "bulletList").type.name).toBe("bulletList");
    expect(turnSecond(open(p(text("one")), h(2, "two")), "code").type.name).toBe("codeBlock");
  });

  it("unwraps a callout into its paragraphs and rewraps it as a quote", () => {
    const callout = { type: "callout", attrs: { variant: "warn" }, content: [p(text("careful"))] };
    expect(turnSecond(open(p(text("one")), callout), "paragraph").type.name).toBe("paragraph");
    expect(turnSecond(open(p(text("one")), callout), "quote").type.name).toBe("blockquote");
  });

  it("offers a block every shape but its own", () => {
    const editor = open(h(2, "Setup"), { type: "horizontalRule" });
    expect(turnTargets(editor.state.doc.child(0))).not.toContain("h2");
    expect(turnTargets(editor.state.doc.child(1))).toEqual([]);
  });
});

describe("whose menu a right click opens", () => {
  const press = (target: Element | null, extra: { shiftKey?: boolean; pointerType?: string } = {}) =>
    ({ target, shiftKey: false, ...extra }) as unknown as MouseEvent;

  it("opens the block menu on plain text with nothing selected", () => {
    const editor = open(p(text("one")));
    expect(keepsBrowserMenu(press(editor.view.dom.querySelector("p")), editor)).toBe(false);
  });

  it("leaves the browser its menu with Shift, under a finger, on a link and outside the page", () => {
    const editor = open(p(text("site", [{ type: "link", attrs: { href: "https://example.com" } }])));
    const paragraph = editor.view.dom.querySelector("p");
    expect(keepsBrowserMenu(press(paragraph, { shiftKey: true }), editor)).toBe(true);
    expect(keepsBrowserMenu(press(paragraph, { pointerType: "touch" }), editor)).toBe(true);
    expect(keepsBrowserMenu(press(editor.view.dom.querySelector("a")), editor)).toBe(true);
    expect(keepsBrowserMenu(press(document.body), editor)).toBe(true);
  });

  it("leaves the browser its menu over selected text, but not over a block selected whole", () => {
    const editor = open(p(text("one")));
    const paragraph = editor.view.dom.querySelector("p");
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1, 4)));
    expect(keepsBrowserMenu(press(paragraph), editor)).toBe(true);
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)));
    expect(keepsBrowserMenu(press(paragraph), editor)).toBe(false);
  });
});
