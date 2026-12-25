import type { Editor, JSONContent } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, Selection, TextSelection, type Transaction } from "@tiptap/pm/state";
import { blockOnScreen, blockRunOf, blocksLabel, countOf, selectBlocks, targetBlocks } from "../editor/blockRange";
import { selectedBlock } from "../../components/editor/extensions/blockFocus";
import { describeBlock, SLASH_ITEMS } from "../editor/blocks";
import { afterTableAt } from "../editor/tables";
import type { Check } from "../editor/checks";
import { findMatches, replaceMatches } from "../editor/find";
import { onItsOwnLine } from "../editor/formulas";
import { acceptAllRewrites } from "../../components/editor/extensions/aiSuggestion";
import { openBlock } from "../../components/editor/extensions/itemTalks";
import { writeCode } from "../editor/blockCode";
import { moveDefinition } from "../editor/assumedTerms";
import { applyFinding, sectionStart, type ReviewItem } from "../editor/review";
import { alignColumn, stepTable, type Axis, type CellAt, type Side, type TableStep } from "../editor/tableShape";
import type { EditorFields } from "../editor/formState";
import type { PartWording } from "../editor/otherPart";
import { isMovable, rightViews, type Layout, type LayoutAction, type LeftPanel, type MovableView, type PanelSideName, type RightTab } from "../editor/layout";
import { currentEntry, moveSection, outlineOf, sectionAt } from "../editor/outline";
import type { DocStatus } from "../lifecycle";
import { EDITOR_NAMES } from "./editorNames";
import { bringEditor } from "./registry";
import { always, done, NOTHING, refused, type Action, type Schema } from "./types";

/** What is said when fields were changed for the author. */
type FieldsNotice = { text: string; detail?: string };

/** What the open editor gives its actions; `EditorWorkspace` registers it. */
export type EditorSurface = {
  editor: Editor;
  layout: Layout;
  dispatchLayout: (action: LayoutAction) => void;
  /** Shows a panel wherever it lives on this screen: a side panel, or the phone's sheet. */
  showPanel: (panel: PanelId) => void;
  startOpen: boolean;
  preview: boolean;
  setPreview: (on: boolean) => void;
  typewriter: boolean;
  setTypewriter: (on: boolean) => void;
  grammarOn: boolean;
  toggleGrammar: () => void;
  status: DocStatus;
  fields: EditorFields;
  setField: <Key extends keyof EditorFields>(key: Key, value: EditorFields[Key]) => void;
  /** Sets fields as one step that can be taken back, and says so. */
  takeFields: (fields: Partial<EditorFields>, notice: FieldsNotice) => void;
  parse: (markdown: string) => JSONContent[];
  /** Saves, asking first where that would put changes in front of readers. */
  save: () => void;
  unpublish: () => void;
  openPublish: (mode: "now" | "schedule") => void;
  toggleShortcuts: () => void;
  openLink: (anchor: HTMLElement | (() => DOMRect)) => void;
  openInsertMenu: (anchor: HTMLElement) => void;
  openMedia: (mode: "upload" | "library") => void;
  openCodebase: () => void;
  openTrace: () => void;
  openPhotoDrawing: () => void;
  closeOverlay: () => void;
  /** Puts `query` in the Find panel's field. */
  find: (query: string) => void;
  /** The documents open as tabs, and the one on screen. */
  openTabs: readonly string[];
  tab: string;
  closeTab: (tab: string) => void;
  /** Does what the button of a note in Checks says. */
  doCheck: (check: Check) => void;
  /** Reads the finished page for accessibility, as Checks does. */
  readPage: () => void;
  /** Changes a wording in another part of the series; whether it was changed. */
  rewordPart: (wording: PartWording) => Promise<boolean>;
  /** Says what the assistant changed, with a button that puts it back. */
  announce: (text: string, undo: () => void) => void;
  /** Says a block was deleted, with a button that brings it back. */
  removed: (name: string, undo: () => void) => void;
};

export const PANELS = ["files", "outline", "find", "history", "block", "document", "checks", "ai", "tools", "start"] as const;
export type PanelId = LeftPanel | RightTab;
const LEFT_PANELS: readonly string[] = ["files", "outline", "find", "history"];
const MOVABLE: readonly MovableView[] = ["outline", "checks", "ai"];
const SIDES: readonly PanelSideName[] = ["left", "right"];

export const BLOCK_STYLES = ["paragraph", "h1", "h2", "h3", "quote", "code"] as const;
export type BlockStyle = (typeof BLOCK_STYLES)[number];
export const MARKS = ["bold", "italic", "strike", "code"] as const;
export type MarkName = (typeof MARKS)[number];
export const LISTS = ["bullet", "task", "ordered"] as const;

/** The most outline entries the assistant is told of. */
const OUTLINE_LIMIT = 200;

const schema = (properties: Schema["properties"], required: readonly string[] = []): Schema => ({ type: "object", properties, required, additionalProperties: false });

/** Formatting and blocks act on the visual document; in the Markdown view the text is the body and you type the syntax. */
const visual = (surface: EditorSurface) => (surface.layout.view === "visual" ? true : "Switch to the visual view first.");

/** Headings, quotes, code and lists: a table cell holds none of them. */
const inText = (surface: EditorSurface) => {
  const view = visual(surface);
  if (view !== true) return view;
  return afterTableAt(surface.editor.state.selection.$from) === null ? true : "A table cell holds text only.";
};

const onBlock = (surface: EditorSurface) => {
  const view = visual(surface);
  if (view !== true) return view;
  return selectedBlock(surface.editor.state) ? true : "No block is selected.";
};

/**
 * Moves the cursor to a block (or selects it, when it can't hold a cursor) and shows it. `keepFocus` leaves the keys
 * where they are, for a search box that steps on with Enter.
 */
function jumpTo(editor: Editor, pos: number, keepFocus = false) {
  const node = editor.state.doc.nodeAt(pos);
  const selection = node?.isAtom ? NodeSelection.create(editor.state.doc, pos) : TextSelection.near(editor.state.doc.resolve(Math.min(pos + 1, editor.state.doc.content.size)));
  const chain = editor.chain();
  if (!keepFocus) chain.focus();
  chain
    .setMeta("addToHistory", false)
    .command(({ tr }) => {
      tr.setSelection(selection);
      return true;
    })
    .scrollIntoView()
    .run();
}

/** Where the top-level heading that reads `wanted` starts: the exact words first, else the first heading that holds them. */
function headingPos(editor: Editor, wanted: string): number | null {
  const headings: { pos: number; text: string }[] = [];
  editor.state.doc.forEach((node, pos) => {
    if (node.type.name === "heading") headings.push({ pos, text: node.textContent.trim().toLowerCase() });
  });
  const needle = wanted.trim().toLowerCase();
  const found = headings.find((heading) => heading.text === needle) ?? headings.find((heading) => needle !== "" && heading.text.includes(needle));
  return found ? found.pos : null;
}

/** `[[` with nothing selected (the picker opens); a selection becomes a wikilink to its slug. */
function toggleWikilink(editor: Editor) {
  const { from, to, empty } = editor.state.selection;
  if (empty) {
    editor.chain().focus().insertContent("[[").run();
    return;
  }
  const target = editor.state.doc.textBetween(from, to).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  editor.chain().focus().toggleMark("wikilink", { target }).run();
}

/** A box around the selection now, for a popover that was opened from the keyboard or the selection's own bar. */
function selectionRect(editor: Editor): DOMRect {
  const { from, to } = editor.state.selection;
  const start = editor.view.coordsAtPos(from);
  const end = editor.view.coordsAtPos(to);
  return new DOMRect(start.left, start.top, Math.max(1, end.right - start.left), end.bottom - start.top);
}

/** A template's blocks without its sample words: a block written in place opens empty, with a hint where the words go. */
function blankTemplate(content: JSONContent[]): JSONContent[] {
  return content.map((node) => (node.content ? { ...node, content: blankTemplate(node.content.filter((child) => child.type !== "text")) } : node));
}

/** The place the last insertion of `tr` filled, in its final document. */
function insertedRange(tr: Transaction): { from: number; to: number } | null {
  const filled: { from: number; to: number }[] = [];
  tr.mapping.maps.forEach((map, index) => {
    const rest = tr.mapping.slice(index + 1);
    map.forEach((_oldFrom, _oldTo, from, to) => {
      if (to > from) filled.push({ from: rest.map(from, -1), to: rest.map(to, 1) });
    });
  });
  return filled.at(-1) ?? null;
}

/**
 * Puts a menu's block in and the caret where writing goes on: inside the block when it holds words, on the line after a
 * divider, and on the block itself when it is edited as a whole (a chart, a diagram), so its own bar opens.
 */
function insertTemplate({ editor, parse }: EditorSurface, source: string, replaced: { from: number; to: number } | null) {
  const parsed = blankTemplate(parse(source));
  const content = parsed.length > 0 ? parsed : [{ type: "paragraph" }];
  const chain = editor.chain().focus();
  (replaced ? chain.insertContentAt(replaced, content) : chain.insertContent(content))
    .command(({ tr }) => {
      const range = insertedRange(tr);
      if (!range) return true;
      const found: { pos: number; node: Node }[] = [];
      tr.doc.nodesBetween(range.from, range.to, (node, pos) => {
        // The line the block was asked for in, cut in two around it, starts before the insertion.
        if (pos >= range.from && node.type.name === content[0].type) found.push({ pos, node });
        return found.length === 0;
      });
      if (found.length === 0) return true;
      const [{ pos, node }] = found;
      const after = pos + node.nodeSize;
      if (node.isAtom && node.type.name !== "horizontalRule") tr.setSelection(NodeSelection.create(tr.doc, pos));
      else if (!node.isAtom) tr.setSelection(Selection.near(tr.doc.resolve(pos + 1)));
      else {
        if (!tr.doc.resolve(after).nodeAfter) tr.insert(after, tr.doc.type.schema.nodes.paragraph.create());
        tr.setSelection(Selection.near(tr.doc.resolve(after)));
      }
      return true;
    })
    .scrollIntoView()
    .run();
}

/** What the open editor shows, for the assistant: its view, its panels, where the cursor is and the document's blocks. */
function describeEditor(surface: EditorSurface) {
  const { editor, layout } = surface;
  const entries = outlineOf(editor.state.doc);
  const current = currentEntry(entries, editor.state.selection.from);
  return {
    view: layout.view,
    preview: surface.preview,
    typewriter: surface.typewriter,
    grammar: surface.grammarOn,
    zen: layout.zen !== null,
    left_panel: layout.leftOpen ? layout.left : null,
    right_panel: layout.rightOpen ? layout.right : null,
    status: surface.status,
    tabs: surface.openTabs,
    current_tab: surface.tab,
    cursor_at: current ? entries.indexOf(current) : null,
    outline: entries.slice(0, OUTLINE_LIMIT).map((entry) => ({ block: entry.code, heading_level: entry.level || null, text: entry.label })),
    outline_cut: entries.length > OUTLINE_LIMIT,
  };
}

type EditorAction<Input> = Action<EditorSurface, Input>;
type None = Record<string, never>;

// ── T0: looking around ──

const setView: EditorAction<{ view: Layout["view"] }> = {
  id: "editor.setView",
  tier: "T0",
  agent: { tool: "ui.set_view", title: "Switch the editor's view", description: "Shows the open draft as the visual page or as its Markdown. It changes nothing in the draft." },
  input: schema({ view: { type: "string", enum: ["visual", "markdown"] } }, ["view"]),
  enabled: always,
  run: (surface, { view }) => (surface.dispatchLayout({ type: "setView", view }), done({ view })),
};

const toggleView: EditorAction<None> = {
  id: "editor.toggleView",
  tier: "T0",
  input: NOTHING,
  enabled: always,
  run: (surface) => (surface.dispatchLayout({ type: "toggleView" }), done()),
};

const openPanel: EditorAction<{ panel: PanelId }> = {
  id: "editor.openPanel",
  tier: "T0",
  agent: { tool: "ui.open_panel", title: "Open an editor panel", description: "Opens one of the editor's panels: files, outline, find, history, block, document, checks, ai, tools or start (only while Start a post is open)." },
  input: schema({ panel: { type: "string", enum: PANELS } }, ["panel"]),
  enabled: (surface, { panel }) => (panel === "start" && !surface.startOpen ? "Start a post is not open." : true),
  run: (surface, { panel }) => (surface.showPanel(panel), done({ opened: panel })),
};

const togglePanel: EditorAction<{ side: PanelSideName }> = {
  id: "editor.togglePanel",
  tier: "T0",
  input: schema({ side: { type: "string", enum: SIDES } }, ["side"]),
  enabled: always,
  run: (surface, { side }) => (surface.dispatchLayout({ type: side === "left" ? "toggleLeft" : "toggleRight" }), done()),
};

const selectActivity: EditorAction<{ panel: LeftPanel }> = {
  id: "editor.selectActivity",
  tier: "T0",
  input: schema({ panel: { type: "string", enum: [...LEFT_PANELS, "checks", "ai"] } }, ["panel"]),
  enabled: always,
  run: (surface, { panel }) => (surface.dispatchLayout({ type: "activity", panel }), done()),
};

const closePanels: EditorAction<None> = {
  id: "editor.closePanels",
  tier: "T0",
  agent: { tool: "ui.close_panels", title: "Close the editor's panels", description: "Closes both side panels so the draft has the whole screen." },
  input: NOTHING,
  enabled: always,
  run: (surface) => (surface.dispatchLayout({ type: "closePanels" }), done()),
};

const toggleZen: EditorAction<None> = {
  id: "editor.toggleZen",
  tier: "T0",
  input: NOTHING,
  enabled: always,
  run: (surface) => (surface.dispatchLayout({ type: "toggleZen" }), done()),
};

const setPreview: EditorAction<{ on?: boolean }> = {
  id: "editor.setPreview",
  tier: "T0",
  agent: { tool: "ui.set_preview", title: "Show or close the preview", description: "Shows the draft as readers would see it, or goes back to editing.", input: schema({ on: { type: "boolean" } }, ["on"]) },
  input: schema({ on: { type: "boolean" } }),
  enabled: always,
  run: (surface, { on }) => (surface.setPreview(on ?? !surface.preview), done({ preview: on ?? !surface.preview })),
};

const toggleShortcuts: EditorAction<None> = {
  id: "editor.toggleShortcuts",
  tier: "T0",
  input: NOTHING,
  enabled: always,
  run: (surface) => (surface.toggleShortcuts(), done()),
};

const goTo: EditorAction<{ pos?: number; to?: number; heading?: string; keepFocus?: boolean }> = {
  id: "editor.goTo",
  tier: "T0",
  agent: {
    tool: "ui.go_to_heading",
    title: "Scroll to a heading",
    description: "Puts the cursor at a heading of the open draft and scrolls it into view. Give the heading's words.",
    input: schema({ heading: { type: "string", description: "The heading's words" } }, ["heading"]),
  },
  input: schema({ pos: { type: "integer" }, to: { type: "integer" }, heading: { type: "string" }, keepFocus: { type: "boolean" } }),
  enabled: (surface) => (surface.preview ? "Close the preview first." : visual(surface)),
  run: (surface, { pos, to, heading, keepFocus }) => {
    const { editor } = surface;
    const target = pos ?? (heading === undefined ? null : headingPos(editor, heading));
    if (target === null || target < 0 || target > editor.state.doc.content.size) return refused(heading === undefined ? "Give a heading." : `No heading reads “${heading}”.`);
    if (to === undefined) jumpTo(editor, target, keepFocus);
    else (keepFocus ? editor.chain() : editor.chain().focus()).setTextSelection({ from: target, to }).scrollIntoView().run();
    return done({ at: target });
  },
};

const find: EditorAction<{ query?: string }> = {
  id: "editor.find",
  tier: "T0",
  agent: {
    tool: "ui.find",
    title: "Find in the draft",
    description: "Opens the editor's Find panel with these words in it, so the owner sees every match. It replaces nothing.",
    input: schema({ query: { type: "string" } }, ["query"]),
  },
  input: schema({ query: { type: "string" } }),
  enabled: always,
  run: (surface, { query }) => {
    surface.showPanel("find");
    if (query !== undefined) surface.find(query);
    return done({ query: query ?? "" });
  },
};

const closeTab: EditorAction<{ tab: string }> = {
  id: "editor.closeTab",
  tier: "T0",
  input: schema({ tab: { type: "string" } }, ["tab"]),
  enabled: always,
  run: (surface, { tab }) => (surface.closeTab(tab), done()),
};

const openLink: EditorAction<None> = {
  id: "editor.openLink",
  tier: "T0",
  input: NOTHING,
  enabled: visual,
  run: (surface, _input, { anchor }) => (surface.openLink(anchor ?? (() => selectionRect(surface.editor))), done()),
};

const openInsertMenu: EditorAction<None> = {
  id: "editor.openInsertMenu",
  tier: "T0",
  input: NOTHING,
  enabled: visual,
  run: (surface, _input, { anchor }) => (anchor ? (surface.openInsertMenu(anchor), done()) : refused("The Insert menu opens beside a button.")),
};

const openMedia: EditorAction<{ mode: "upload" | "library" }> = {
  id: "editor.openMedia",
  tier: "T0",
  input: schema({ mode: { type: "string", enum: ["upload", "library"] } }, ["mode"]),
  enabled: visual,
  run: (surface, { mode }) => (surface.openMedia(mode), done()),
};

const openCode: EditorAction<{ pos: number; window?: boolean }> = {
  id: "editor.openCode",
  tier: "T0",
  input: schema({ pos: { type: "integer" }, window: { type: "boolean" } }, ["pos"]),
  enabled: visual,
  run: ({ editor }, { pos, window: large }) => ((large ? editor.commands.openCodeWindow(pos) : editor.commands.openSource(pos)) ? done() : refused("That block has no code to open.")),
};

const askBlock: EditorAction<{ pos: number }> = {
  id: "editor.askBlock",
  tier: "T0",
  input: schema({ pos: { type: "integer" } }, ["pos"]),
  enabled: visual,
  run: ({ editor }, { pos }) => (openBlock(editor, pos) ? done() : refused("There is no block there.")),
};

const readPage: EditorAction<None> = {
  id: "editor.readPage",
  tier: "T0",
  input: NOTHING,
  enabled: always,
  run: (surface) => (surface.showPanel("checks"), surface.readPage(), done()),
};

// ── T2: preferences of this browser ──

const setTypewriter: EditorAction<{ on?: boolean }> = {
  id: "editor.setTypewriter",
  tier: "T2",
  agent: { tool: "ui.set_typewriter", title: "Set typewriter mode", description: "Turns the editor's typewriter mode (the line being written stays centred, the rest dims) on or off in this browser.", input: schema({ on: { type: "boolean" } }, ["on"]) },
  input: schema({ on: { type: "boolean" } }),
  enabled: always,
  run: (surface, { on }) => {
    const before = surface.typewriter;
    surface.setTypewriter(on ?? !before);
    return { ok: true, content: { typewriter: on ?? !before }, undo: () => surface.setTypewriter(before) };
  },
};

const setGrammar: EditorAction<{ on?: boolean }> = {
  id: "editor.setGrammar",
  tier: "T2",
  agent: { tool: "ui.set_grammar", title: "Set the grammar check", description: "Turns the editor's grammar and style underlines on or off.", input: schema({ on: { type: "boolean" } }, ["on"]) },
  input: schema({ on: { type: "boolean" } }),
  enabled: always,
  run: (surface, { on }) => {
    const wanted = on ?? !surface.grammarOn;
    if (wanted === surface.grammarOn) return done({ grammar: wanted });
    surface.toggleGrammar();
    return { ok: true, content: { grammar: wanted }, undo: surface.toggleGrammar };
  },
};

const moveView: EditorAction<{ view: MovableView; to: PanelSideName }> = {
  id: "editor.moveView",
  tier: "T2",
  agent: { tool: "ui.move_view", title: "Move a view to the other side", description: "Moves Outline, Checks or AI to the left or the right panel in this browser." },
  input: schema({ view: { type: "string", enum: MOVABLE }, to: { type: "string", enum: SIDES } }, ["view", "to"]),
  enabled: always,
  run: (surface, { view, to }) => {
    if (!isMovable(view)) return refused("That view does not move.");
    const before = surface.layout;
    surface.dispatchLayout({ type: "moveView", view, to });
    return { ok: true, content: { view, side: to }, undo: () => surface.dispatchLayout({ type: "restore", layout: before }) };
  },
};

// ── T1: changing the draft ──

const setBlockStyle: EditorAction<{ style: BlockStyle }> = {
  id: "editor.setBlockStyle",
  tier: "T1",
  input: schema({ style: { type: "string", enum: BLOCK_STYLES } }, ["style"]),
  enabled: inText,
  run: ({ editor }, { style }) => {
    const chain = editor.chain().focus();
    if (style === "paragraph") chain.setParagraph().run();
    else if (style === "quote") chain.toggleBlockquote().run();
    else if (style === "code") chain.toggleCodeBlock().run();
    else chain.setHeading({ level: Number(style.slice(1)) as 1 | 2 | 3 }).run();
    return done();
  },
};

const toggleMark: EditorAction<{ mark: MarkName }> = {
  id: "editor.toggleMark",
  tier: "T1",
  input: schema({ mark: { type: "string", enum: MARKS } }, ["mark"]),
  enabled: visual,
  run: ({ editor }, { mark }) => (editor.chain().focus().toggleMark(mark).run(), done()),
};

const wikilink: EditorAction<None> = {
  id: "editor.toggleWikilink",
  tier: "T1",
  input: NOTHING,
  enabled: visual,
  run: ({ editor }) => (toggleWikilink(editor), done()),
};

/** Takes away whichever link the cursor is in, the whole of it and not only the selected part. */
function removeLink(editor: Editor) {
  for (const mark of ["link", "wikilink"]) {
    if (editor.isActive(mark)) editor.chain().extendMarkRange(mark).unsetMark(mark).run();
  }
}

/** Links the selection to an address or a page, in place of any link there; with nothing selected or linked, `words` go in as the link. */
const setLink: EditorAction<{ url?: string; page?: string; words: string }> = {
  id: "editor.setLink",
  tier: "T1",
  input: schema({ url: { type: "string" }, page: { type: "string" }, words: { type: "string" } }, ["words"]),
  enabled: visual,
  run: ({ editor }, { url, page, words }) => {
    if (!url && !page) return refused("Give an address or a page.");
    const mark = url ? { type: "link", attrs: { href: url } } : { type: "wikilink", attrs: { target: page } };
    removeLink(editor);
    const chain = editor.chain().focus();
    if (editor.state.selection.empty) chain.insertContent({ type: "text", text: words, marks: [mark] }).run();
    else chain.unsetMark("link").unsetMark("wikilink").setMark(mark.type, mark.attrs).run();
    return done();
  },
};

const unlink: EditorAction<None> = {
  id: "editor.unlink",
  tier: "T1",
  input: NOTHING,
  enabled: visual,
  run: ({ editor }) => (removeLink(editor), done()),
};

const toggleList: EditorAction<{ list: (typeof LISTS)[number] }> = {
  id: "editor.toggleList",
  tier: "T1",
  input: schema({ list: { type: "string", enum: LISTS } }, ["list"]),
  enabled: inText,
  run: ({ editor }, { list }) => {
    const chain = editor.chain().focus();
    if (list === "bullet") chain.toggleBulletList().run();
    else if (list === "task") chain.toggleTaskList().run();
    else chain.toggleOrderedList().run();
    return done();
  },
};

const insertTable: EditorAction<None> = {
  id: "editor.insertTable",
  tier: "T1",
  input: NOTHING,
  enabled: visual,
  run: ({ editor }) => (editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), done()),
};

// These are run from the panels too, which work on the page while the Markdown view covers it: the page comes back with the change on it.

/** What goes into the draft: Markdown, or the editor's own nodes when Markdown does not hold what is meant. */
type PutIn = { markdown?: string; content?: JSONContent[]; from?: number; to?: number; stay?: boolean };

/**
 * Puts text or blocks at the cursor, at `from`, or in the place of what stands from `from` to `to`; nothing at all takes that away.
 * `stay` leaves the cursor and the keys where they are. One press is one undo step.
 */
const putIn: EditorAction<PutIn> = {
  id: "editor.putIn",
  tier: "T1",
  input: schema({ markdown: { type: "string" }, content: { type: "array" }, from: { type: "integer" }, to: { type: "integer" }, stay: { type: "boolean" } }),
  enabled: always,
  run: ({ editor, parse }, { markdown, content = markdown ? parse(markdown) : [], from, to = from, stay = false }) => {
    const size = editor.state.doc.content.size;
    if (from !== undefined && to !== undefined && (from < 0 || to < from || to > size)) return refused("The draft changed since, so that place is gone.");
    if (content.length === 0 && from === to) return refused("There is nothing to insert.");
    const chain = editor.chain().command(({ tr }) => (closeHistory(tr), true));
    if (!stay) chain.focus();
    if (from === undefined || to === undefined) chain.insertContent(content);
    else if (content.length === 0) chain.deleteRange({ from, to });
    else chain.insertContentAt({ from, to }, content, { updateSelection: !stay });
    return chain.run() ? done({ at: from ?? null }) : refused("It does not fit there.");
  },
};

/** Changes words in place, all of them in one undo step. `was` is what a place has to say still, for a change worked out earlier. */
const replaceWords: EditorAction<{ changes: { from: number; to: number; with: string; was?: string }[] }> = {
  id: "editor.replaceWords",
  tier: "T1",
  input: schema({ changes: { type: "array", description: "Places in the draft and what each one says instead" } }, ["changes"]),
  enabled: always,
  run: ({ editor }, { changes }) => {
    const { doc, tr } = editor.state;
    if (changes.length === 0) return refused("There is nothing to change.");
    if (changes.some(({ from, to, was }) => to > doc.content.size || (was !== undefined && doc.textBetween(from, to) !== was))) return refused("The draft changed since.");
    // Last first, so that an earlier change never moves the later ones.
    for (const { from, to, with: words } of [...changes].sort((a, b) => b.from - a.from)) tr.insertText(words, from, to);
    editor.view.dispatch(tr);
    return done({ changed: changes.length });
  },
};

const linkWords: EditorAction<{ from: number; to: number; slug: string; was: string }> = {
  id: "editor.linkWords",
  tier: "T1",
  input: schema({ from: { type: "integer" }, to: { type: "integer" }, slug: { type: "string" }, was: { type: "string" } }, ["from", "to", "slug", "was"]),
  enabled: always,
  run: ({ editor }, { from, to, slug, was }) => {
    const { doc, tr, schema: nodes } = editor.state;
    if (to > doc.content.size || doc.textBetween(from, to) !== was) return refused("The draft changed since.");
    editor.view.dispatch(tr.addMark(from, to, nodes.marks.wikilink.create({ target: slug })));
    return done();
  },
};

/** Changes the block (or image) at `pos` where it stands: its settings, what kind of block it is, the code it holds. */
const setBlock: EditorAction<{ pos: number; attributes?: Record<string, unknown>; type?: string; code?: string }> = {
  id: "editor.setBlock",
  tier: "T1",
  input: schema({ pos: { type: "integer" }, attributes: { type: "object" }, type: { type: "string" }, code: { type: "string" } }, ["pos"]),
  enabled: always,
  run: ({ editor }, { pos, attributes, type, code }) => {
    const { doc, tr, schema: nodes } = editor.state;
    const node = pos <= doc.content.size ? doc.nodeAt(pos) : null;
    if (!node) return refused("That block is not there any more.");
    if (type) tr.setNodeMarkup(pos, nodes.nodes[type], attributes);
    else if (attributes) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attributes });
    if (code !== undefined) writeCode(tr, pos, node, code);
    editor.view.dispatch(tr);
    return done();
  },
};

/** Puts another text in the place of the whole draft, as one edit: an earlier version, or the draft with its blocks mended. */
const setBody: EditorAction<{ body: JSONContent }> = {
  id: "editor.setBody",
  tier: "T1",
  input: schema({ body: { type: "object" } }, ["body"]),
  enabled: always,
  run: ({ editor }, { body }) => (editor.commands.setContent(body) ? done() : refused("The text could not be put in.")),
};

const acceptRewrite: EditorAction<{ id?: string; stay?: boolean }> = {
  id: "editor.acceptRewrite",
  tier: "T1",
  input: schema({ id: { type: "string" }, stay: { type: "boolean" } }),
  enabled: always,
  run: ({ editor }, { id, stay }) => ((stay ? editor.chain() : editor.chain().focus()).acceptRewrite(id).run() ? done() : refused("There is no such suggestion.")),
};

const acceptRewrites: EditorAction<None> = {
  id: "editor.acceptRewrites",
  tier: "T1",
  input: NOTHING,
  enabled: always,
  run: ({ editor }) => (acceptAllRewrites(editor) ? done() : refused("No suggestion is waiting.")),
};

const acceptGhost: EditorAction<None> = {
  id: "editor.acceptGhost",
  tier: "T1",
  input: NOTHING,
  enabled: visual,
  run: ({ editor }) => (editor.chain().focus().acceptGhost().run() ? done() : refused("No suggestion is waiting.")),
};

/** Makes the changes a review proposes; `done` holds the ids of those that still had their place. */
const applyFindings: EditorAction<{ items: ReviewItem[] }> = {
  id: "editor.applyFindings",
  tier: "T1",
  input: schema({ items: { type: "array" } }, ["items"]),
  enabled: always,
  run: ({ editor }, { items }) => {
    const { tr } = editor.state;
    const applied = items.filter((item) => applyFinding(tr, item, sectionStart(tr.doc, item.heading))).map((item) => item.id);
    if (applied.length === 0) return refused("The draft changed since.");
    editor.view.dispatch(tr);
    return done({ applied });
  },
};

const moveDefinitionUp: EditorAction<{ term: string; pos: number; to: number }> = {
  id: "editor.moveDefinition",
  tier: "T1",
  input: schema({ term: { type: "string" }, pos: { type: "integer" }, to: { type: "integer" } }, ["term", "pos", "to"]),
  enabled: always,
  run: ({ editor }, input) =>
    editor
      .chain()
      .focus()
      .command(({ tr }) => moveDefinition(tr, input))
      .scrollIntoView()
      .run()
      ? done()
      : refused("The draft changed since."),
};

const formulaAlone: EditorAction<{ from: number; to: number; tex: string }> = {
  id: "editor.formulaAlone",
  tier: "T1",
  input: schema({ from: { type: "integer" }, to: { type: "integer" }, tex: { type: "string" } }, ["from", "to", "tex"]),
  enabled: visual,
  run: ({ editor }, { from, to, tex }) =>
    editor
      .chain()
      .focus()
      .command(({ tr }) => onItsOwnLine(tr, { from, to, tex, display: false }) !== null)
      .run()
      ? done()
      : refused("The formula cannot stand on its own line there."),
};

const changeTable: EditorAction<{ at: CellAt; axis?: Axis; step?: TableStep; side?: Side }> = {
  id: "editor.changeTable",
  tier: "T1",
  input: schema({ at: { type: "object", description: "The table's position and the row and column of a cell" }, axis: { type: "string", enum: ["row", "column"] }, step: { type: "string" }, side: { type: "string" } }, ["at"]),
  enabled: visual,
  run: ({ editor }, { at, axis, step, side }) => {
    const tr = side ? alignColumn(editor.state, at, side) : axis && step ? stepTable(editor.state, at, axis, step) : null;
    if (tr) editor.view.dispatch(tr);
    editor.view.focus();
    return tr ? done() : refused("The table cannot do that there.");
  },
};

const doCheck: EditorAction<{ check: Check }> = {
  id: "editor.doCheck",
  tier: "T1",
  input: schema({ check: { type: "object", description: "A note of Checks, with the button that was pressed as its action" } }, ["check"]),
  enabled: always,
  run: (surface, { check }) => (check.action ? (surface.doCheck(check), done()) : refused("That note has no button.")),
};

/** The other part gets it in its draft, or in the pending changes of a live one, with Undo. */
const rewordPart: EditorAction<PartWording> = {
  id: "editor.rewordPart",
  tier: "T1",
  input: schema({ slug: { type: "string" }, part: { type: "integer" }, find: { type: "string" }, with: { type: "string" } }, ["slug", "part", "find", "with"]),
  enabled: always,
  run: (surface, wording) => ({ ok: true, settled: surface.rewordPart(wording) }),
};

/** Takes away what was typed to ask for something that comes later, and keeps the caret where it stood: a line that held nothing else stays, empty. */
function emptyLine(editor: Editor, typed: { from: number; to: number }) {
  const isWholeBlock = editor.state.doc.resolve(typed.from).depth === 0;
  const chain = editor.chain().focus();
  (isWholeBlock ? chain.insertContentAt(typed, { type: "paragraph" }).setTextSelection(typed.from + 1) : chain.deleteRange(typed)).run();
}

const insertItem: EditorAction<{ item: string; from?: number; to?: number }> = {
  id: "editor.insertItem",
  tier: "T1",
  input: schema({ item: { type: "string" }, from: { type: "integer" }, to: { type: "integer" } }, ["item"]),
  enabled: visual,
  run: (surface, { item, from, to }) => {
    // The slash menu offers the most: the plain blocks and everything in the Insert menu.
    const found = SLASH_ITEMS.find((candidate) => candidate.id === item);
    if (!found) return refused(`There is no block called ${item}.`);
    surface.closeOverlay();
    // A range is what the block takes the place of, such as the `/table` typed to ask for it.
    const replaced = from !== undefined && to !== undefined ? { from, to } : null;
    if (found.insert.kind === "markdown") {
      insertTemplate(surface, found.insert.source, replaced);
      return done();
    }
    if (replaced) emptyLine(surface.editor, replaced);
    if (found.insert.kind === "image") surface.openMedia("upload");
    else if (found.insert.kind === "codebase") surface.openCodebase();
    else if (found.insert.kind === "photo") surface.openPhotoDrawing();
    else surface.openTrace();
    return done();
  },
};

const insertBlockBelow: EditorAction<{ pos: number }> = {
  id: "editor.insertBlockBelow",
  tier: "T1",
  input: schema({ pos: { type: "integer" } }, ["pos"]),
  enabled: visual,
  run: ({ editor }, { pos }) => {
    const node = editor.state.doc.nodeAt(pos);
    if (!node) return refused("There is no block there.");
    // An empty line is already the place for the new block.
    const empty = node.type.name === "paragraph" && node.content.size === 0;
    const at = empty ? pos : pos + node.nodeSize;
    const chain = editor.chain();
    if (!empty) chain.insertContentAt(at, { type: "paragraph" });
    // The slash menu opens on the line.
    chain.setTextSelection(at + 1).insertContent("/").focus().run();
    return done();
  },
};

/**
 * Where an action on whole blocks starts. Acting on one block puts the caret back in it; several blocks selected together
 * have no caret, and focusing them would raise a touch screen's keyboard over them.
 */
const blockChain = (editor: EditorSurface["editor"]) => (blockRunOf(editor.state.selection) ? editor.chain().scrollIntoView() : editor.chain().focus());

const startSelecting: EditorAction<None> = {
  id: "editor.selectBlocks",
  tier: "T1",
  input: NOTHING,
  enabled: visual,
  run: ({ editor }) => {
    const { state, view } = editor;
    const at = blockOnScreen(view);
    view.dispatch(state.tr.setSelection(blockRunOf(state.selection) ? Selection.near(state.selection.$from) : selectBlocks(state.doc, at, at)));
    // Nothing is typed while blocks are picked, so a phone's keyboard gives the page its room back.
    if (window.matchMedia("(pointer: coarse)").matches) view.dom.blur();
    return done();
  },
};

const moveBlock: EditorAction<{ direction: "up" | "down" }> = {
  id: "editor.moveBlock",
  tier: "T1",
  input: schema({ direction: { type: "string", enum: ["up", "down"] } }, ["direction"]),
  enabled: onBlock,
  run: ({ editor }, { direction }) => (blockChain(editor).moveBlock(direction === "up" ? -1 : 1).run() ? done() : refused("The block is already at that end.")),
};

const duplicateBlock: EditorAction<None> = {
  id: "editor.duplicateBlock",
  tier: "T1",
  input: NOTHING,
  enabled: onBlock,
  run: ({ editor }) => (blockChain(editor).duplicateBlock().run(), done()),
};

const deleteBlock: EditorAction<None> = {
  id: "editor.deleteBlock",
  tier: "T1",
  input: NOTHING,
  enabled: onBlock,
  run: ({ editor, removed }) => {
    const run = targetBlocks(editor.state);
    if (!run) return refused("No block is selected.");
    const count = countOf(run);
    const name = count === 1 ? describeBlock(editor.state.doc.child(run.first)).name : blocksLabel(count);
    const deleted = editor.state.doc.slice(run.from, run.to).content;
    blockChain(editor).deleteBlock().run();
    const after = editor.state.doc;
    removed(name, () => {
      // Untouched since, the history takes it back whole; typed past, only what was deleted returns, where it was.
      if (editor.state.doc === after) editor.chain().focus().undo().run();
      else editor.chain().focus().insertContentAt(Math.min(run.from, editor.state.doc.content.size), deleted.toJSON()).run();
    });
    return done();
  },
};

const moveOutlineSection: EditorAction<{ from: number; slot: number }> = {
  id: "editor.moveSection",
  tier: "T1",
  input: schema({ from: { type: "integer" }, slot: { type: "integer" } }, ["from", "slot"]),
  enabled: always,
  run: ({ editor }, { from, slot }) => {
    const section = sectionAt(editor.state.doc, from);
    if (!section) return refused("That is not a heading.");
    editor.view.dispatch(moveSection(editor.state.tr, section, slot).scrollIntoView());
    return done({ landed: slot > section.to ? slot - (section.to - section.from) : slot });
  },
};

const replace: EditorAction<{ query: string; replacement: string; all?: boolean; index?: number; caseSensitive?: boolean; wholeWord?: boolean; regex?: boolean }> = {
  id: "editor.replace",
  tier: "T1",
  input: schema(
    { query: { type: "string" }, replacement: { type: "string" }, all: { type: "boolean" }, index: { type: "integer" }, caseSensitive: { type: "boolean" }, wholeWord: { type: "boolean" }, regex: { type: "boolean" } },
    ["query", "replacement"],
  ),
  enabled: always,
  run: ({ editor }, { query, replacement, all, index = 0, caseSensitive = false, wholeWord = false, regex = false }) => {
    const options = { query, caseSensitive, wholeWord, regex };
    const { matches } = findMatches(editor.state.doc, options);
    const targets = all ? matches : matches.slice(index, index + 1);
    if (targets.length === 0) return refused("No match to replace.");
    editor.view.dispatch(replaceMatches(editor.state.tr, targets, options, replacement));
    return done({ replaced: targets.length });
  },
};

/** `stay` keeps the keys in the field the press came from, such as a code window's. */
const undo: EditorAction<{ stay?: boolean }> = {
  id: "editor.undo",
  tier: "T1",
  input: schema({ stay: { type: "boolean" } }),
  enabled: visual,
  run: ({ editor }, { stay }) => ((stay ? editor.chain() : editor.chain().focus()).undo().run(), done()),
};

const redo: EditorAction<{ stay?: boolean }> = {
  id: "editor.redo",
  tier: "T1",
  input: schema({ stay: { type: "boolean" } }),
  enabled: visual,
  run: ({ editor }, { stay }) => ((stay ? editor.chain() : editor.chain().focus()).redo().run(), done()),
};

const setPurpose: EditorAction<{ pos: number; line: string }> = {
  id: "editor.setPurpose",
  tier: "T1",
  input: schema({ pos: { type: "integer" }, line: { type: "string" } }, ["pos", "line"]),
  // Not only the visual view: a line still being written is kept as the view changes, and the editor's document holds it.
  enabled: always,
  run: ({ editor }, { pos, line }) => {
    const node = editor.state.doc.nodeAt(pos);
    if (node?.type.name !== "heading") return refused("That is not a heading.");
    const text = line.replace(/\s+/g, " ").trim();
    if (text !== (node.attrs.purpose ?? "")) editor.view.dispatch(closeHistory(editor.state.tr).setNodeAttribute(pos, "purpose", text || null));
    return done();
  },
};

/** With a `notice` the change is said, with Undo on it: what the assistant wrote and the author took. */
const setFields: EditorAction<{ fields: Partial<EditorFields>; notice?: FieldsNotice }> = {
  id: "editor.setFields",
  tier: "T1",
  input: schema({ fields: { type: "object", description: "Field names of the Document panel and their new values" }, notice: { type: "object" } }, ["fields"]),
  enabled: always,
  run: (surface, { fields, notice }) => {
    const unknown = Object.keys(fields).find((key) => !(key in surface.fields));
    if (unknown) return refused(`There is no field called ${unknown}.`);
    if (notice) surface.takeFields(fields, notice);
    else for (const key of Object.keys(fields) as (keyof EditorFields)[]) surface.setField(key, fields[key] as EditorFields[typeof key]);
    return done();
  },
};

// ── T3: the owner's press ──

const save: EditorAction<None> = {
  id: "editor.save",
  tier: "T3",
  input: NOTHING,
  enabled: always,
  run: (surface) => (surface.save(), done()),
};

const publish: EditorAction<{ mode: "now" | "schedule" }> = {
  id: "editor.publish",
  tier: "T3",
  input: schema({ mode: { type: "string", enum: ["now", "schedule"] } }, ["mode"]),
  enabled: (surface, { mode }) => (mode === "now" && surface.status === "published" ? "The post is already published." : true),
  run: (surface, { mode }) => (surface.openPublish(mode), done()),
};

const unpublish: EditorAction<None> = {
  id: "editor.unpublish",
  tier: "T3",
  input: NOTHING,
  enabled: (surface) => (surface.status === "published" ? true : "The post is not published."),
  run: (surface) => (surface.unpublish(), done()),
};

/** Every action of the editor. */
const EDITOR_ACTIONS = {
  setView,
  toggleView,
  openPanel,
  togglePanel,
  selectActivity,
  closePanels,
  toggleZen,
  setPreview,
  toggleShortcuts,
  goTo,
  find,
  closeTab,
  openLink,
  openInsertMenu,
  openMedia,
  openCode,
  askBlock,
  readPage,
  setTypewriter,
  setGrammar,
  moveView,
  setBlockStyle,
  toggleMark,
  toggleWikilink: wikilink,
  toggleList,
  insertTable,
  setLink,
  unlink,
  putIn,
  replaceWords,
  linkWords,
  setBlock,
  setBody,
  acceptRewrite,
  acceptRewrites,
  acceptGhost,
  applyFindings,
  moveDefinition: moveDefinitionUp,
  formulaAlone,
  changeTable,
  doCheck,
  rewordPart,
  insertItem,
  insertBlockBelow,
  moveBlock,
  duplicateBlock,
  deleteBlock,
  selectBlocks: startSelecting,
  moveSection: moveOutlineSection,
  replace,
  undo,
  redo,
  setPurpose,
  setFields,
  save,
  publish,
  unpublish,
};

type InputOf<A> = A extends { run: (surface: never, input: infer Input, origin: never) => unknown } ? Input : never;
/** What each action of the editor takes, by the action's id. */
export type EditorInputs = { [Key in keyof typeof EDITOR_ACTIONS as `editor.${Key}`]: InputOf<(typeof EDITOR_ACTIONS)[Key]> };

bringEditor({ actions: EDITOR_ACTIONS, names: EDITOR_NAMES, describe: describeEditor });

/** The views a panel can show on this screen, in the order of the keys ⌘⌥1 and on. */
export function panelAt(layout: Layout, startOpen: boolean, key: number): RightTab | undefined {
  return rightViews(layout, startOpen)[key - 1];
}
