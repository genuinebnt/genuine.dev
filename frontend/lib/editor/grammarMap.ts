import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { parseDirective, type Directive } from "../directives";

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

/** A directive's contributed slice of the combined check text. */
export interface DirectiveSegment {
  name: string;
  /** 0-based count of prior directives with the same `name`, matching the
   *  `seen` counter `EditorForm.jumpToBlock` uses to locate a specific one. */
  occurrence: number;
  textFrom: number;
  textTo: number;
}

export interface GrammarCheckPayload {
  /** Prose text followed by each non-empty directive's extracted prose,
   *  everything joined with the same "\n\n" block separator TipTap's own
   *  `getText()` uses — one string, one backend call. */
  text: string;
  /** Covers `text[0, proseLength)`. */
  proseSegments: TextSegment[];
  proseLength: number;
  directiveSegments: DirectiveSegment[];
}

const BLOCK_SEPARATOR = "\n\n";

/** Directive model keys that are structural (enums/ids), never prose to grammar-check. */
const NON_PROSE_KEYS = new Set([
  "kind",
  "variant",
  "color",
  "domain",
  "emoji",
  "svg",
  "wide",
  "name",
  "source",
  "year",
]);

/** Recursively collects every prose-looking string field off a parsed directive model. */
function collectProseStrings(value: unknown, out: string[]): void {
  if (typeof value === "string") {
    if (value.trim()) out.push(value.trim());
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectProseStrings(item, out);
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) {
      if (NON_PROSE_KEYS.has(key)) continue;
      collectProseStrings(v, out);
    }
  }
}

/** Prose text a directive contributes to a grammar check, or "" if it has none worth checking. */
export function directiveProseText(model: Directive): string {
  const parts: string[] = [];
  collectProseStrings(model, parts);
  return parts.join(BLOCK_SEPARATOR);
}

/**
 * Walks the document once, building both the plain text to send for grammar
 * checking and a map back from text offsets to ProseMirror positions.
 *
 * Deliberately not `editor.getText()` — that produces text with no position
 * map, and reconstructing one by re-walking the doc separately risks the two
 * traversals drifting apart. Building both together from one walk keeps them
 * correct by construction. Directive nodes are atoms with no child text, so
 * they contribute nothing here — their prose is extracted separately by
 * `buildGrammarCheckPayload` and appended after, since inline decorations
 * can't address node attributes anyway (see `GrammarCheck.ts`).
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

/** Builds the single combined payload (prose + every directive's prose) sent per check. */
export function buildGrammarCheckPayload(doc: ProseMirrorNode): GrammarCheckPayload {
  const { text: proseText, segments: proseSegments } = extractProseWithMap(doc);
  let text = proseText;
  const directiveSegments: DirectiveSegment[] = [];
  const nameCounts = new Map<string, number>();

  doc.descendants((node) => {
    if (node.type.name !== "directive") return true;
    const name = String(node.attrs.name ?? "");
    const occurrence = nameCounts.get(name) ?? 0;
    nameCounts.set(name, occurrence + 1);

    const model = parseDirective(name, String(node.attrs.source ?? ""));
    const prose = directiveProseText(model);
    if (!prose) return true;

    text += BLOCK_SEPARATOR;
    const textFrom = text.length;
    text += prose;
    directiveSegments.push({ name, occurrence, textFrom, textTo: text.length });
    return true;
  });

  return { text, proseSegments, proseLength: proseText.length, directiveSegments };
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

/**
 * Harper rules that assume a full grammatical sentence (must start with a
 * capital letter, has a "reasonable" sentence length, …) produce nothing but
 * false positives against directive-body content: timeline entries, card
 * fields, and similar are deliberately short labels/fragments, not prose
 * paragraphs — matched by message text since harper's `Lint` doesn't expose
 * a rule id, only a `lint_kind` bucket shared with genuinely useful checks
 * (e.g. proper-noun capitalization) that must stay on for this same content.
 */
const FRAGMENT_INAPPROPRIATE_MESSAGE_PATTERNS = [
  /does not start with a capital letter/i,
  /this sentence is \d+ words? long/i,
];

export function isFragmentInappropriate(message: string): boolean {
  return FRAGMENT_INAPPROPRIATE_MESSAGE_PATTERNS.some((p) => p.test(message));
}
