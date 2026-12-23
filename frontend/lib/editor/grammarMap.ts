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
 * Stands in for an inline span that is not prose (inline code, a formula, raw inline). Deleting the
 * span leaves "Use  to run it", which harper reports as a double space and a missing object;
 * a plain noun keeps the sentence shaped the way the author wrote it. It starts with a
 * consonant so "a `x`" is not flipped to "an", and issues that touch it are dropped anyway.
 */
export const PLACEHOLDER = "thing";

/** A UTF-16 range of the extracted text that is a placeholder, not something the author typed. */
export interface PlaceholderRange {
  from: number;
  to: number;
}

/** One passage of a `:::` block, in UTF-16 units: `runs` are the parts written the same way in the block's source. */
export interface BlockPassage {
  text: string;
  runs: { textFrom: number; textTo: number; sourceFrom: number }[];
  standIns: PlaceholderRange[];
}

/** A run of the extracted text that comes from the source of the `:::` block at `pos`. */
export interface BlockSegment {
  textFrom: number;
  textTo: number;
  pos: number;
  sourceFrom: number;
}

/** A formula in running text, by the rule the site renders it with: no space inside the dollars, no digit after them. */
const FORMULA = /\$\$[^$]+\$\$|\$(?![\s$])[^$\n]*[^\s$]\$(?!\d)|\$[^\s$]\$(?!\d)/g;

const CLOSING_PUNCTUATION = /^[\s.,;:!?)\]}]/;

/**
 * Walks the document once, building both the plain text to send for grammar
 * checking and a map back from text offsets to ProseMirror positions.
 *
 * Deliberately not `editor.getText()` — that produces text with no position
 * map, and reconstructing one by re-walking the doc separately risks the two
 * traversals drifting apart. Building both together from one walk keeps them
 * correct by construction. Directive and raw blocks are atoms holding source,
 * not prose, so they contribute nothing, unless `readBlock` takes the sentences out of a directive;
 * those map to `blocks`, not to `segments`. Inline code, formulas and raw inline spans become
 * one {@link PLACEHOLDER} (adjacent ones collapse to a single placeholder so no
 * repeated word appears); footnote references and images are removed together with
 * the space before them.
 */
export function extractProseWithMap(doc: ProseMirrorNode, readBlock?: (directive: ProseMirrorNode) => BlockPassage[]): {
  text: string;
  segments: TextSegment[];
  placeholders: PlaceholderRange[];
  blocks: BlockSegment[];
} {
  let text = "";
  const segments: TextSegment[] = [];
  const placeholders: PlaceholderRange[] = [];
  const blocks: BlockSegment[] = [];
  let endsWithPlaceholder = false;
  let removedAfterSpace = false;

  const appendPlaceholder = () => {
    if (endsWithPlaceholder) return;
    const from = text.length;
    text += PLACEHOLDER;
    placeholders.push({ from, to: text.length });
    endsWithPlaceholder = true;
    removedAfterSpace = false;
  };

  const appendProse = (value: string, pmFrom: number) => {
    // "word [^1]." must not become "word ." once the reference is gone.
    if (removedAfterSpace && CLOSING_PUNCTUATION.test(value) && text.endsWith(" ")) {
      text = text.slice(0, -1);
      const last = segments[segments.length - 1];
      if (last && last.textTo > text.length) last.textTo = text.length;
    }
    const textFrom = text.length;
    text += value;
    segments.push({ textFrom, textTo: text.length, pmFrom });
    endsWithPlaceholder = false;
    removedAfterSpace = false;
  };

  const appendText = (value: string, pmFrom: number) => {
    let read = 0;
    for (const formula of value.matchAll(FORMULA)) {
      if (formula.index > read) appendProse(value.slice(read, formula.index), pmFrom + read);
      appendPlaceholder();
      read = formula.index + formula[0].length;
    }
    if (read < value.length) appendProse(value.slice(read), pmFrom + read);
  };

  const appendBlock = (passages: BlockPassage[], pos: number) => {
    for (const passage of passages) {
      if (text.length > 0) text += BLOCK_SEPARATOR;
      const start = text.length;
      text += passage.text;
      for (const { textFrom, textTo, sourceFrom } of passage.runs) blocks.push({ textFrom: start + textFrom, textTo: start + textTo, pos, sourceFrom });
      for (const { from, to } of passage.standIns) placeholders.push({ from: start + from, to: start + to });
    }
  };

  doc.nodesBetween(0, doc.content.size, (node, pos) => {
    // Code isn't prose — grammar rules (article/verb agreement, spelling)
    // produce nothing but false positives against identifiers and syntax.
    // Returning `false` skips descending into this node's children entirely.
    if (node.type.name === "codeBlock") return false;
    if (node.type.name === "directive" && readBlock) {
      appendBlock(readBlock(node), pos);
      return false;
    }
    if (node.isBlock && pos > 0 && text.length > 0) {
      text += BLOCK_SEPARATOR;
      endsWithPlaceholder = false;
      removedAfterSpace = false;
    }
    if (node.isText && node.text) {
      // Inline code (single backticks) is a mark on regular text, not a separate node.
      if (node.marks?.some((m) => m.type.name === "code")) appendPlaceholder();
      else appendText(node.text, pos);
      return true;
    }
    if (node.isInline && node.isAtom) {
      if (node.type.name === "rawInline") appendPlaceholder();
      else removedAfterSpace = text.endsWith(" ");
    }
    return true;
  });

  // A trailing block that contributes no text of its own (a directive atom, an
  // empty paragraph) still opens with a separator — trimming it here is just
  // removing dead whitespace, never a real text offset, so `segments` (built
  // only from actual text nodes) stays correct without adjustment.
  const trimmed = text.trimEnd();
  return { text: trimmed, segments, placeholders: placeholders.filter((p) => p.to <= trimmed.length), blocks };
}

/**
 * Whether an issue is an artefact of a placeholder rather than something the author wrote:
 * anything overlapping one, and any non-spelling issue on the word right before or after it
 * (article choice, agreement and capitalisation all depend on what the code stands for).
 */
export function isPlaceholderArtefact(
  issue: { from: number; to: number; kind: string },
  placeholders: PlaceholderRange[],
): boolean {
  return placeholders.some((p) => {
    if (issue.from < p.to && issue.to > p.from) return true;
    if (issue.kind.toLowerCase() === "spelling") return false;
    return issue.to >= p.from - 1 && issue.from <= p.to + 1;
  });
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

/** The sentence of `text` containing `offset`, split on `.`, `?`, `!` and paragraph breaks. */
export function sentenceAround(text: string, offset: number): string {
  const before = text.slice(0, offset);
  const lastBreak = before.search(/[.?!]\s[^.?!]*$/);
  const lastParagraph = before.lastIndexOf("\n\n");
  const start = Math.max(lastParagraph === -1 ? 0 : lastParagraph + 2, lastBreak === -1 ? 0 : lastBreak + 2);
  const rest = text.slice(offset);
  const end = rest.search(/[.?!](\s|$)|\n\n/);
  return text.slice(start, end === -1 ? text.length : offset + end + 1).trim();
}

/**
 * Identity of one warning for "Ignore once": the rule, the words it covers and their sentence.
 * It stops matching as soon as the sentence is edited, which is when a fresh look is wanted.
 */
export function ignoreKey(rule: string, spanText: string, sentence: string): string {
  return `${rule}\u0000${spanText}\u0000${sentence}`;
}
