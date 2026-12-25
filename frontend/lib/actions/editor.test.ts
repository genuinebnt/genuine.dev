// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { UndoRedo } from "@tiptap/extensions";
import { NodeSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BlockCommands } from "../../components/editor/extensions/blockCommands";
import { TableCells } from "../../components/editor/extensions/tableCells";
import { selectBlocks } from "../editor/blockRange";
import { BLANK_DOC, fieldsFromDoc } from "../editor/formState";
import { DEFAULT_LAYOUT, layoutReducer, type Layout } from "../editor/layout";
import { SLASH_ITEMS } from "../editor/blocks";
import { schemaExtensions } from "../editor/schema";
import { h, p, text } from "../editor/testing";
import "./editor";
import type { EditorSurface } from "./editor";
import { runAction, runAgentAction } from "./registry";
import { registerSurface } from "./surfaces";

const releases: (() => void)[] = [];
afterEach(() => releases.splice(0).forEach((release) => release()));

/** A real editor behind the surface; only the workspace's React state is stood in for. */
function open(status: EditorSurface["status"] = "draft") {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...schemaExtensions(), BlockCommands, TableCells, UndoRedo],
    content: { type: "doc", content: [h(2, "Setup"), p(text("one")), h(2, "Results"), p(text("two"))] },
  });
  const state = { layout: DEFAULT_LAYOUT as Layout, typewriter: false, view: [] as string[] };
  const fields = fieldsFromDoc(BLANK_DOC);
  const surface: EditorSurface = {
    editor,
    get layout() {
      return state.layout;
    },
    dispatchLayout: (action) => (state.layout = layoutReducer(state.layout, action)),
    showPanel: vi.fn(),
    startOpen: false,
    preview: false,
    setPreview: vi.fn(),
    get typewriter() {
      return state.typewriter;
    },
    setTypewriter: (on) => (state.typewriter = on),
    grammarOn: true,
    toggleGrammar: vi.fn(),
    status,
    fields,
    setField: vi.fn(),
    takeFields: vi.fn(),
    doCheck: vi.fn(),
    readPage: vi.fn(),
    rewordPart: vi.fn(async () => true),
    // The codec's part, for the few templates these tests insert.
    parse: (source) =>
      source === "" ? []
      : source === "---" ? [{ type: "horizontalRule" }]
      : source.startsWith("## ") ? [h(2, source.slice(3))]
      : source.startsWith(":::chart") ? [{ type: "directive", attrs: { name: "chart", source } }]
      : [p(text(source))],
    save: vi.fn(),
    unpublish: vi.fn(),
    openPublish: vi.fn(),
    toggleShortcuts: vi.fn(),
    openLink: vi.fn(),
    openInsertMenu: vi.fn(),
    openMedia: vi.fn(),
    openCodebase: vi.fn(),
    openTrace: vi.fn(),
    openPhotoDrawing: vi.fn(),
    closeOverlay: vi.fn(),
    find: vi.fn(),
    openTabs: ["queues"],
    tab: "queues",
    closeTab: vi.fn(),
    announce: vi.fn(),
    removed: vi.fn(),
  };
  releases.push(registerSurface("editor", () => surface));
  releases.push(() => editor.destroy());
  return { editor, surface, state };
}

const headings = (editor: Editor) => {
  const found: string[] = [];
  editor.state.doc.forEach((node) => void (node.type.name === "heading" && found.push(node.textContent)));
  return found;
};

describe("editing through the actions", () => {
  it("moves a heading's section and undoes it in one step", () => {
    const { editor } = open();
    const results = editor.state.doc.child(0).nodeSize + editor.state.doc.child(1).nodeSize;
    expect(runAction("editor.moveSection", { from: results, slot: 0 }).ok).toBe(true);
    expect(headings(editor)).toEqual(["Results", "Setup"]);
    runAction("editor.undo");
    expect(headings(editor)).toEqual(["Setup", "Results"]);
  });

  it("deletes the block the cursor is in", () => {
    const { editor } = open();
    editor.commands.setTextSelection(1);
    runAction("editor.deleteBlock");
    expect(headings(editor)).toEqual(["Results"]);
  });

  it("brings back several deleted blocks, also after more was typed", () => {
    const { editor, surface } = open();
    const text = () => editor.state.doc.textBetween(0, editor.state.doc.content.size, "|");
    const before = text();
    const deleteFirstTwo = () => {
      editor.view.dispatch(editor.state.tr.setSelection(selectBlocks(editor.state.doc, 0, 1)));
      runAction("editor.deleteBlock");
      expect(headings(editor)).toEqual(["Results"]);
      const [name, undo] = vi.mocked(surface.removed).mock.lastCall!;
      expect(name).toBe("2 blocks");
      return undo;
    };
    deleteFirstTwo()();
    expect(text()).toBe(before);

    const undo = deleteFirstTwo();
    editor.commands.insertContentAt(editor.state.doc.content.size - 1, "!");
    undo();
    expect(text()).toBe(`${before}!`);
  });

  it("moves and duplicates a block by the keys, through the same actions", () => {
    const { editor } = open();
    const press = (key: string, modifiers: KeyboardEventInit) => editor.view.someProp("handleKeyDown", (handle) => handle(editor.view, new KeyboardEvent("keydown", { key, ...modifiers })));
    editor.commands.setTextSelection(1);
    press("ArrowDown", { altKey: true });
    expect(editor.state.doc.child(0).textContent).toBe("one");
    press("d", { ctrlKey: true });
    expect(headings(editor)).toEqual(["Setup", "Setup", "Results"]);
  });

  it("puts a chosen block where the words that asked for it were", () => {
    const { editor } = open();
    const from = editor.state.doc.child(0).nodeSize;
    const to = from + editor.state.doc.child(1).nodeSize;
    expect(runAction("editor.insertItem", { item: "table", from, to })).toMatchObject({ ok: true });
    expect(editor.state.doc.textContent).not.toContain("one");
    expect(editor.state.doc.childCount).toBe(4);
  });

  it("keeps the line that asked for a block that comes later, empty and with the caret in it", () => {
    const { editor, surface } = open();
    const from = editor.state.doc.child(0).nodeSize;
    runAction("editor.insertItem", { item: "photo-drawing", from, to: from + editor.state.doc.child(1).nodeSize });
    expect(surface.openPhotoDrawing).toHaveBeenCalled();
    expect(editor.state.doc.child(1).content.size).toBe(0);
    expect(editor.state.selection.$from.before()).toBe(from);
  });

  it("opens a block to write in empty, with the caret in it", () => {
    const { editor } = open();
    const from = editor.state.doc.child(0).nodeSize;
    runAction("editor.insertItem", { item: "h2", from, to: from + editor.state.doc.child(1).nodeSize });
    editor.commands.insertContent("Typed");
    expect(headings(editor)).toEqual(["Setup", "Typed", "Results"]);
  });

  it("goes on below a divider, and stays on a chart so its own bar opens", () => {
    const { editor } = open();
    const end = editor.state.doc.content.size;
    runAction("editor.insertItem", { item: "divider", from: end - 5, to: end });
    editor.commands.insertContent("after");
    expect(editor.state.doc.content.content.slice(-2).map((node) => node.type.name + node.textContent)).toEqual(["horizontalRule", "paragraphafter"]);
    runAction("editor.insertItem", { item: "chart" });
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
  });

  it("puts a block asked for in a table cell after the table, with the caret in it", () => {
    const { editor } = open();
    editor.commands.setContent({ type: "doc", content: [p(text("before"))] });
    editor.commands.focus("end");
    editor.commands.insertTable({ rows: 2, cols: 2 });
    const from = editor.state.selection.from;
    editor.commands.insertContent("/h2");
    runAction("editor.insertItem", { item: "h2", from, to: from + 3 });
    editor.commands.insertContent("Typed");
    const [table, heading] = editor.state.doc.content.content.slice(-2);
    expect([table.type.name, table.textContent, heading.type.name, heading.textContent]).toEqual(["table", "", "heading", "Typed"]);
  });

  it("knows every block a menu offers, the plain ones of the slash menu included", () => {
    open();
    expect(SLASH_ITEMS.filter((item) => !runAction("editor.insertItem", { item: item.id }).ok).map((item) => item.id)).toEqual([]);
  });

  it("opens the block menu on an empty line, and on a new line under a block that has words", () => {
    const { editor } = open();
    const words = () => editor.state.doc.content.content.map((node) => node.textContent);
    runAction("editor.insertBlockBelow", { pos: 0 });
    expect(words()).toEqual(["Setup", "/", "one", "Results", "two"]);
    const empty = editor.state.doc.child(0).nodeSize;
    editor.commands.deleteRange({ from: empty + 1, to: empty + 2 });
    runAction("editor.insertBlockBelow", { pos: empty });
    expect(words()).toEqual(["Setup", "/", "one", "Results", "two"]);
  });

  it("writes what a section is for on its heading, as one undo step", () => {
    const { editor } = open();
    expect(runAction("editor.setPurpose", { pos: 0, line: "  get  it running " }).ok).toBe(true);
    expect(editor.state.doc.child(0).attrs.purpose).toBe("get it running");
    runAction("editor.undo");
    expect(editor.state.doc.child(0).attrs.purpose).toBeNull();
    expect(runAction("editor.setPurpose", { pos: editor.state.doc.child(0).nodeSize, line: "x" }).ok).toBe(false);
  });

  it("replaces one match or all of them", () => {
    const { editor } = open();
    expect(runAction("editor.replace", { query: "t", replacement: "T", all: true })).toMatchObject({ ok: true, content: { replaced: 3 } });
    expect(headings(editor)).toEqual(["SeTup", "ResulTs"]);
    expect(runAction("editor.replace", { query: "zzz", replacement: "" }).ok).toBe(false);
  });

  it("refuses formatting in the Markdown view", () => {
    const { editor } = open();
    runAction("editor.setView", { view: "markdown" });
    expect(runAction("editor.toggleMark", { mark: "bold" })).toEqual({ ok: false, message: "Switch to the visual view first." });
    expect(editor.state.storedMarks).toBeNull();
  });

  it("puts blocks in the place of others as one undo step, and takes a stretch away when given nothing", () => {
    const { editor } = open();
    const first = editor.state.doc.child(0).nodeSize;
    const before = editor.state.doc;
    expect(runAction("editor.putIn", { from: 0, to: first, markdown: "## Start" }).ok).toBe(true);
    expect(headings(editor)).toEqual(["Start", "Results"]);
    runAction("editor.undo");
    expect(editor.state.doc.eq(before)).toBe(true);
    runAction("editor.putIn", { from: 0, to: first, content: [] });
    expect(headings(editor)).toEqual(["Results"]);
    expect(runAction("editor.putIn", { from: 0, to: 9999, markdown: "x" }).ok).toBe(false);
    expect(runAction("editor.putIn", { from: 0, markdown: "" }).ok).toBe(false);
  });

  it("leaves the cursor where it was when asked to stay", () => {
    const { editor } = open();
    editor.commands.setTextSelection(2);
    runAction("editor.putIn", { from: editor.state.doc.content.size, markdown: "three", stay: true });
    expect(editor.state.doc.lastChild?.textContent).toBe("three");
    expect(editor.state.selection.from).toBe(2);
  });

  it("changes several words in one undo step, and none of them once one has changed", () => {
    const { editor } = open();
    const places = [{ from: 1, to: 6, with: "Install", was: "Setup" }, { from: 8, to: 11, with: "1", was: "one" }];
    expect(editor.state.doc.textBetween(8, 11)).toBe("one");
    expect(runAction("editor.replaceWords", { changes: places }).ok).toBe(true);
    expect([editor.state.doc.child(0).textContent, editor.state.doc.child(1).textContent]).toEqual(["Install", "1"]);
    const changed = editor.state.doc;
    expect(runAction("editor.replaceWords", { changes: places }).ok).toBe(false);
    expect(editor.state.doc.eq(changed)).toBe(true);
    runAction("editor.undo");
    expect(headings(editor)).toEqual(["Setup", "Results"]);
  });

  it("changes a block's settings where it stands, from a panel over the Markdown view too", () => {
    const { editor } = open();
    runAction("editor.setView", { view: "markdown" });
    expect(runAction("editor.setBlock", { pos: 0, attributes: { level: 3 } }).ok).toBe(true);
    expect(editor.state.doc.child(0).attrs.level).toBe(3);
    expect(editor.state.doc.child(0).textContent).toBe("Setup");
    expect(runAction("editor.setBlock", { pos: 9999, attributes: { level: 3 } }).ok).toBe(false);
  });

  it("links the selected words, moves the link to a page and takes it away", () => {
    const { editor } = open();
    const marks = () => editor.state.doc.child(1).firstChild?.marks.map((mark) => [mark.type.name, mark.attrs.href ?? mark.attrs.target]);
    editor.commands.setTextSelection({ from: 8, to: 11 });
    runAction("editor.setLink", { url: "https://example.com", words: "example.com" });
    expect(marks()).toEqual([["link", "https://example.com"]]);
    runAction("editor.setLink", { page: "queues", words: "Queues" });
    expect(marks()).toEqual([["wikilink", "queues"]]);
    runAction("editor.unlink");
    expect(marks()).toEqual([]);
  });

  it("takes a suggested field as one step that can be undone, and says when a wording in another part was changed", async () => {
    const { surface } = open();
    runAction("editor.setFields", { fields: { summary: "Short." }, notice: { text: "Summary set" } });
    expect(surface.takeFields).toHaveBeenCalledWith({ summary: "Short." }, { text: "Summary set" });
    expect(surface.setField).not.toHaveBeenCalled();
    const asked = runAction("editor.rewordPart", { slug: "part-2", part: 2, find: "queue", with: "ring" });
    expect(asked.ok && (await asked.settled)).toBe(true);
  });

  it("reads the finished page in Checks", () => {
    const { surface } = open();
    runAction("editor.readPage");
    expect(surface.showPanel).toHaveBeenCalledWith("checks");
    expect(surface.readPage).toHaveBeenCalled();
  });

  it("refuses a field the document does not have", () => {
    const { surface } = open();
    expect(runAction("editor.setFields", { fields: { nope: 1 } as never }).ok).toBe(false);
    expect(surface.setField).not.toHaveBeenCalled();
    expect(runAction("editor.setFields", { fields: { title: "Queues" } }).ok).toBe(true);
    expect(surface.setField).toHaveBeenCalledWith("title", "Queues");
  });

  it("publishes a draft but never a post that is already live", () => {
    const draft = open();
    runAction("editor.publish", { mode: "now" });
    expect(draft.surface.openPublish).toHaveBeenCalledWith("now");
    const live = open("published");
    expect(runAction("editor.publish", { mode: "now" }).ok).toBe(false);
    expect(live.surface.openPublish).not.toHaveBeenCalled();
  });
});

describe("the assistant moving around the editor", () => {
  it("goes to a heading by its words", () => {
    const { editor } = open();
    expect(runAgentAction("editor.goTo", { heading: "results" }).ok).toBe(true);
    expect(editor.state.selection.$from.parent.textContent).toBe("Results");
    expect(runAgentAction("editor.goTo", { heading: "Nothing" })).toEqual({ ok: false, message: "No heading reads “Nothing”." });
  });

  it("changes a preference and offers to put it back", () => {
    const { surface, state } = open();
    expect(runAgentAction("editor.setTypewriter", { on: true })).toEqual({ ok: true, content: { typewriter: true }, outside: false });
    expect(state.typewriter).toBe(true);
    const [said, undo] = vi.mocked(surface.announce).mock.calls[0];
    expect(said).toContain("typewriter");
    undo();
    expect(state.typewriter).toBe(false);
  });

  it("describes the editor's view, panels and blocks when it looks", () => {
    const { editor } = open();
    editor.commands.setTextSelection(1);
    releases.push(registerSurface("page", () => ({ navigate: vi.fn(), read: () => ({ pathname: "/admin/edit/queues", title: "Queues", selection: "", text: "", outside: false }) })));
    const result = runAgentAction("ui.snapshot", {});
    expect(result.ok && (result.content as { available_tools: string[] }).available_tools).toEqual(expect.arrayContaining(["ui.snapshot", "ui.go_to_heading"]));
    expect(result.ok && (result.content as { editor: unknown }).editor).toMatchObject({
      cursor_at: 0,
      view: "visual",
      right_panel: "document",
      status: "draft",
      tabs: ["queues"],
      outline: [{ block: "H2", heading_level: 2, text: "Setup" }, { block: "P", heading_level: null, text: "one" }, { block: "H2", heading_level: 2, text: "Results" }, { block: "P", heading_level: null, text: "two" }],
    });
  });
});
