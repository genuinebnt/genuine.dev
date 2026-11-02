/**
 * Colours for the Markdown view, line by line.
 *
 * This is a highlighter, not a parser: the WASM codec decides what the Markdown means. It
 * needs one piece of state to be right, whether a line is inside a code fence (a `#` or
 * `:::` there is code, not a heading or a directive), so it walks the lines as a two-state
 * machine and tokenises each line on its own.
 */

export type MarkdownToken = {
  text: string;
  /** The `.mdsrc` class: heading, directive, attribute, quoted string, code fence. */
  kind: "h" | "d" | "a" | "q" | "c" | null;
};

type FenceState = { inFence: false } | { inFence: true; marker: string; length: number };

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^ {0,3}#{1,6}(\s|$)/;
const DIRECTIVE = /^(\s*:{3,}[\w-]*)(.*)$/;
const QUOTED = /("(?:[^"\\]|\\.)*"?)/;
const ATTRIBUTE = /^(\s*)([\w-]+=)/;

export function highlightMarkdown(markdown: string): MarkdownToken[][] {
  let state: FenceState = { inFence: false };
  return markdown.split("\n").map((line) => {
    const fence = FENCE.exec(line);
    if (state.inFence) {
      const closes = fence && fence[1][0] === state.marker && fence[1].length >= state.length && line.trim() === fence[1];
      if (closes) {
        state = { inFence: false };
        return [{ text: line, kind: "c" }];
      }
      return [{ text: line, kind: null }];
    }
    if (fence) {
      state = { inFence: true, marker: fence[1][0], length: fence[1].length };
      return [{ text: line, kind: "c" }];
    }
    if (HEADING.test(line)) return [{ text: line, kind: "h" }];
    const directive = DIRECTIVE.exec(line);
    if (directive) return [{ text: directive[1], kind: "d" }, ...directiveArguments(directive[2])];
    return [{ text: line, kind: null }];
  });
}

/** A directive line's arguments: quoted titles and `key=` attributes stand out. */
function directiveArguments(rest: string): MarkdownToken[] {
  const tokens: MarkdownToken[] = [];
  for (const part of rest.split(QUOTED)) {
    if (!part) continue;
    if (part.startsWith('"')) {
      tokens.push({ text: part, kind: "q" });
      continue;
    }
    let remaining = part;
    for (let attribute = ATTRIBUTE.exec(remaining); attribute; attribute = ATTRIBUTE.exec(remaining)) {
      if (attribute[1]) tokens.push({ text: attribute[1], kind: null });
      tokens.push({ text: attribute[2], kind: "a" });
      remaining = remaining.slice(attribute[0].length);
    }
    if (remaining) tokens.push({ text: remaining, kind: null });
  }
  return tokens;
}

/** Line and column (both from 1) of an offset into the text. */
export function lineAndColumn(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, offset);
  const lineStart = before.lastIndexOf("\n") + 1;
  return { line: before.split("\n").length, column: offset - lineStart + 1 };
}

/** The offset where a line (from 1) starts. */
export function offsetOfLine(text: string, line: number): number {
  let offset = 0;
  for (let current = 1; current < line; current++) {
    const next = text.indexOf("\n", offset);
    if (next < 0) return text.length;
    offset = next + 1;
  }
  return offset;
}
