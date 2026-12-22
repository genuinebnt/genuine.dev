/**
 * The editor's document schema: one TipTap node or mark per `EditorNode` / `Mark` in
 * `backend/crates/render/src/editor/`, with the same names and attributes. Markdown is
 * converted to and from this schema by the WASM renderer only (`renderWasm.ts`), so the
 * attributes here are exactly the ones the Rust codec reads and writes.
 *
 * The schema carries no views and no editing behaviour (undo, drop cursor, placeholders): the
 * editor adds those, and its NodeViews, on top, which keeps this file usable where React
 * isn't (the benchmarks, the tests).
 */

import { Extension, Mark, Node, mergeAttributes, type Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { common, createLowlight } from "lowlight";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import { BulletList, OrderedList, TaskItem, TaskList } from "@tiptap/extension-list";
import type { Schema } from "@tiptap/pm/model";
import { cellFromHtml } from "./tables";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";

/** The callout tones the renderer knows (`CALLOUT_VARIANTS` in the Rust codec). */
export const CALLOUT_VARIANTS = ["warn", "info", "tip", "success", "danger", "note"] as const;
export type CalloutVariant = (typeof CALLOUT_VARIANTS)[number];

/** Whether a Markdown list is tight (no blank lines between items); kept so a save doesn't
 *  loosen every list it touches. */
const tight = {
  tight: { default: true, rendered: false },
};

export const EditorBulletList = BulletList.extend({
  addAttributes() {
    return { ...this.parent?.(), ...tight };
  },
});

export const EditorOrderedList = OrderedList.extend({
  addAttributes() {
    return { ...this.parent?.(), ...tight };
  },
});

export const EditorTable = Table.extend({
  addAttributes() {
    return { ...this.parent?.(), alignments: { default: [], rendered: false } };
  },
});

/** A cell holds lines of text: Markdown has nothing else for one, so a list or another table in it would be gone on the next save. */
const cell = (tag: "td" | "th") => ({
  content: "paragraph+",
  parseHTML: () => [{ tag, getContent: (dom: globalThis.Node, schema: Schema) => cellFromHtml(dom as HTMLElement, schema) }],
});

export const EditorTableCell = TableCell.extend(cell("td"));
export const EditorTableHeader = TableHeader.extend(cell("th"));

export const EditorLink = Link.extend({
  addAttributes() {
    return { ...this.parent?.(), title: { default: null } };
  },
}).configure({ openOnClick: false, autolink: false });

/** What a section is for (`lib/editor/purposes.ts`), on its heading so that it moves with it. Not written to Markdown or the clipboard. */
export const SectionPurpose = Extension.create({
  name: "sectionPurpose",
  addGlobalAttributes() {
    return [{ types: ["heading"], attributes: { purpose: { default: null, rendered: false, keepOnSplit: false } } }];
  },
});

/** A fenced code block and its info string, field by field, highlighted with lowlight as you type
 *  (the site highlights with syntect when it renders; see `renderWasm.ts` for why not here). */
export const EditorCodeBlock = CodeBlockLowlight.extend({
  addAttributes() {
    return {
      language: { default: null, rendered: false },
      filename: { default: null, rendered: false },
      highlight: { default: null, rendered: false },
      wrap: { default: false, rendered: false },
      lineNumbers: { default: true, rendered: false },
      runnable: { default: false, rendered: false },
    };
  },
}).configure({ lowlight: createLowlight(common), defaultLanguage: "plaintext" });

/** `:::callout tone "Title"`: prose inside, editable in place. */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      variant: { default: null },
      title: { default: "" },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-callout": "" }), 0];
  },
});

/** `:::aside avatar "Who"`: a line in a character's voice. */
export const Aside = Node.create({
  name: "aside",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      avatar: { default: "" },
      title: { default: "" },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-aside]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-aside": "" }), 0];
  },
});

/** Any other `:::` directive, carried as its source and shown as the site renders it. */
export const Directive = Node.create({
  name: "directive",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      name: { default: "" },
      source: { default: "" },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-directive]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-directive": "" })];
  },
});

/** A block the codec keeps verbatim: raw HTML, footnote definitions, mixed task lists. */
export const RawBlock = Node.create({
  name: "rawBlock",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() {
    return { source: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "pre[data-raw-block]" }];
  },
  renderHTML({ node }) {
    return ["pre", { "data-raw-block": "" }, node.attrs.source as string];
  },
});

/** Inline raw HTML, kept verbatim. */
export const RawInline = Node.create({
  name: "rawInline",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return { source: { default: "" } };
  },
  renderHTML({ node }) {
    return ["code", { "data-raw-inline": "" }, node.attrs.source as string];
  },
});

/** `[^label]`. */
export const FootnoteReference = Node.create({
  name: "footnoteReference",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return { label: { default: "" } };
  },
  renderHTML({ node }) {
    return ["sup", { "data-footnote": node.attrs.label as string }, `[${node.attrs.label as string}]`];
  },
});

/** `[[target]]` / `[[target|label]]`: the marked text is the label. */
export const Wikilink = Mark.create({
  name: "wikilink",
  inclusive: false,
  addAttributes() {
    return { target: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "a[data-wikilink]", getAttrs: (el) => ({ target: (el as HTMLElement).dataset.wikilink }) }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["a", { class: "ed-wikilink", "data-wikilink": HTMLAttributes.target as string }, 0];
  },
});

/** Every extension that defines the document's shape. */
export function schemaExtensions(): Extensions {
  return [
    StarterKit.configure({
      codeBlock: false,
      bulletList: false,
      orderedList: false,
      link: false,
      // Markdown has no underline; a Cmd+U would make text the codec can't write.
      underline: false,
      dropcursor: false,
      gapcursor: false,
      undoRedo: false,
      trailingNode: false,
    }),
    SectionPurpose,
    EditorBulletList,
    EditorOrderedList,
    TaskList,
    TaskItem.configure({ nested: true }),
    EditorCodeBlock,
    EditorLink,
    Image.configure({ inline: true }),
    EditorTable,
    TableRow,
    EditorTableHeader,
    EditorTableCell,
    Callout,
    Aside,
    Directive,
    RawBlock,
    RawInline,
    FootnoteReference,
    Wikilink,
  ];
}
