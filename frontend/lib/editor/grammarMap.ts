import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/**
 * One contiguous run of plain text extracted from the document, and the
 * ProseMirror position its first character lives at. Positions inside the
 * run are `segment.pmFrom + (textOffset - segment.textFrom)` — text nodes
 * count their content in UTF-16 code units, and so do ProseMirror positions
 * within them, so the offset delta carries over unchanged.
 */
export interface TextSegment {
  textFrom: number;
  textTo: number;
  pmFrom: number;
}

const BLOCK_SEPARATOR = "\n\n";

/**
 * Walks the document once, building both the plain text to send for grammar
 * checking and a map back from text offsets to ProseMirror positions.
 *
 * Deliberately not `editor.getText()` — that produces text with no position
 * map, and reconstructing one by re-walking the doc separately risks the two
 * traversals drifting apart. Building both together from one walk keeps them
 * correct by construction. Directive and raw blocks are atoms holding source,
 * not prose, so they contribute nothing.
 */
export function extractProseWithMap(doc: ProseMirrorNode): { text: string; segments: TextSegment[] } {
  let text = "";
  const segments: TextSegment[] = [];

  doc.nodesBetween(0, doc.content.size, (node, pos) => {
    // Code isn't prose — grammar rules (article/verb agreement, spelling)
    // produce nothing but false positives against identifiers and syntax.
    // Returning `false` skips descending into this node's children entirely.
    if (node.type.name === "codeBlock") return false;
    if (node.isBlock && pos > 0 && text.length > 0) {
      text += BLOCK_SEPARATOR;
    }
    // Inline code (single backticks) is a mark on regular text, not a
    // separate node like a fenced code block — same "not prose" reasoning,
    // just checked a different way since there's no node to skip descending into.
    const hasCodeMark = node.marks?.some((m) => m.type.name === "code");
    if (node.isText && node.text && !hasCodeMark) {
      const textFrom = text.length;
      text += node.text;
      segments.push({ textFrom, textTo: text.length, pmFrom: pos });
    }
    return true;
  });

  // A trailing block that contributes no text of its own (a directive atom, an
  // empty paragraph) still opens with a separator — trimming it here is just
  // removing dead whitespace, never a real text offset, so `segments` (built
  // only from actual text nodes) stays correct without adjustment.
  return { text: text.trimEnd(), segments };
}

/** Maps a UTF-16 text offset back to a ProseMirror doc position, or `null` if out of range. */
export function mapTextOffsetToPos(segments: TextSegment[], offset: number): number | null {
  for (const seg of segments) {
    if (offset >= seg.textFrom && offset <= seg.textTo) {
      return seg.pmFrom + (offset - seg.textFrom);
    }
  }
  return null;
}

/**
 * Harper spans count Unicode scalar values (Rust `char`s); JS string
 * indices count UTF-16 code units. They agree for all of BMP (effectively
 * all real-world prose) and diverge only inside astral-plane characters
 * (emoji, rare CJK extensions) — this builds the exact conversion table
 * rather than assuming they always match.
 */
export function codepointOffsetsToUtf16(text: string): number[] {
  const offsets: number[] = [0];
  let utf16 = 0;
  for (const ch of text) {
    utf16 += ch.length;
    offsets.push(utf16);
  }
  return offsets;
}
