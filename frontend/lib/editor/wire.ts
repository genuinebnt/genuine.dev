/**
 * The editor's document as it's sent to be saved: a compact stream written straight from the
 * ProseMirror document, read by `backend/crates/render/src/editor/wire.rs` (which documents
 * the grammar).
 *
 * JSON came first, but `getJSON` + `JSON.stringify` here and reading it in Rust cost more
 * than writing the Markdown, and made saving slower than the JavaScript serializer it
 * replaced (`frontend/bench/editorCodec.mjs`).
 */

import type { Mark, Node } from "@tiptap/pm/model";

const NODE = "\u0001";
const ATTR = "\u0002";
const VALUE = "\u0003";
const END = "\u0004";
const TEXT = "\u0005";
const MARK = "\u0006";

/** The separators, which can't appear in text: pasted text could hold them, and they mean
 *  nothing in Markdown. */
const HAS_SEPARATOR = /[\u0001-\u0006]/;
const SEPARATORS = /[\u0001-\u0006]/g;

function clean(text: string): string {
  return HAS_SEPARATOR.test(text) ? text.replace(SEPARATORS, "") : text;
}

function attrs(values: Record<string, unknown>): string {
  let out = "";
  for (const key in values) {
    const value = values[key];
    if (value === null || value === undefined) continue;
    const written = Array.isArray(value) ? value.map((entry) => entry ?? "").join(",") : String(value);
    out += ATTR + key + VALUE + clean(written);
  }
  return out;
}

function marks(list: readonly Mark[]): string {
  let out = "";
  for (const mark of list) out += MARK + mark.type.name + attrs(mark.attrs);
  return out;
}

function item(node: Node): string {
  if (node.isText) return marks(node.marks) + TEXT + clean(node.text ?? "");
  let out = marks(node.marks) + NODE + node.type.name + attrs(node.attrs);
  node.forEach((child) => {
    out += item(child);
  });
  return out + END;
}

/** `doc` in the save stream. */
export function encodeDocument(doc: Node): string {
  return item(doc);
}
