/**
 * Purpose lines (EditorRoom board, section 4): one line per section that says what it is for. While the draft is open a line is
 * an attribute of its heading, so it moves, is renamed and is undone with it. Markdown has no place for it, so it is saved
 * beside the draft in `metadata.purposes` and put back on the headings when the text is read again. Readers never see it.
 */

import type { JSONContent } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import type { DocMetadata } from "../admin/types";

export const PURPOSE_LIMIT = 160;

/** A line and the heading it stands under; of headings that read the same, lines go to the first ones, in order. */
export type PurposeLine = { heading: string; line: string };

/** One heading of the draft with what stands under it, up to the next heading. */
export type PurposeSection = { pos: number; level: number; heading: string; line: string };

export function sectionsOf(doc: Node): PurposeSection[] {
  const sections: PurposeSection[] = [];
  doc.forEach((node, pos) => {
    if (node.type.name !== "heading") return;
    sections.push({ pos, level: node.attrs.level as number, heading: node.textContent.trim(), line: String(node.attrs.purpose ?? "") });
  });
  return sections;
}

const linesOf = (sections: PurposeSection[]): PurposeLine[] => sections.filter((section) => section.line !== "").map(({ heading, line }) => ({ heading, line }));

/** The lines stored with a document; anything malformed is left out. */
export function storedPurposes(metadata: DocMetadata | null | undefined): PurposeLine[] {
  const stored: unknown = metadata?.purposes;
  if (!Array.isArray(stored)) return [];
  return stored.flatMap((entry) => {
    const { heading, line } = (entry ?? {}) as Partial<PurposeLine>;
    return typeof heading === "string" && typeof line === "string" && line.trim() ? [{ heading, line: line.trim() }] : [];
  });
}

/** `metadata` with the lines the draft holds now. */
export function withStoredPurposes(metadata: DocMetadata, doc: Node): DocMetadata {
  const { purposes: _before, ...rest } = metadata;
  const purposes = linesOf(sectionsOf(doc));
  return purposes.length > 0 ? { ...rest, purposes } : rest;
}

/**
 * `content` read from Markdown, with the lines back on their headings. `before` is the draft it takes the place of: when it
 * has as many headings, one that only changed its words keeps its line.
 */
export function withPurposes(content: JSONContent, lines: PurposeLine[], before?: Node): JSONContent {
  const headings = (content.content ?? []).filter((node) => node.type === "heading");
  if (headings.length === 0) return content;
  const texts = headings.map((node) => textOf(node).trim());
  const found = new Map<JSONContent, string>();
  const waiting = [...lines];
  headings.forEach((node, index) => {
    const at = waiting.findIndex((line) => line.heading === texts[index]);
    if (at >= 0) found.set(node, waiting.splice(at, 1)[0].line);
  });
  const old = before ? sectionsOf(before) : [];
  if (old.length === headings.length) {
    headings.forEach((node, index) => {
      const { heading, line } = old[index];
      if (line && !found.has(node) && waiting.some((left) => left.heading === heading && left.line === line)) found.set(node, line);
    });
  }
  if (found.size === 0) return content;
  return { ...content, content: content.content?.map((node) => (found.has(node) ? { ...node, attrs: { ...node.attrs, purpose: found.get(node) } } : node)) };
}

const textOf = (node: JSONContent): string => node.text ?? (node.content ?? []).map(textOf).join("");

/** The lines on the page, to carry over to a text that takes its place. */
export const purposesOf = (doc: Node): PurposeLine[] => linesOf(sectionsOf(doc));
