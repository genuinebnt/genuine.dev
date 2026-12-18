/** Where the cursor is in a file, and the lines a selection covers: for the status bar and "Step from lines". */
export interface Cursor {
  readonly line: number;
  readonly col: number;
  readonly fromLine: number;
  readonly toLine: number;
}

/** A change to the text and where the selection ends up. */
export interface TextEdit {
  readonly text: string;
  readonly from: number;
  readonly to: number;
}

export const INDENT = 4;

const lineOf = (text: string, at: number): number => {
  let line = 1;
  for (let i = text.indexOf("\n"); i !== -1 && i < at; i = text.indexOf("\n", i + 1)) line += 1;
  return line;
};

const lineStart = (text: string, at: number): number => (at === 0 ? 0 : text.lastIndexOf("\n", at - 1) + 1);

/**
 * The selection `[from, to]` as lines. A selection that takes whole lines ends just after the last
 * newline; that line is not selected, so it is not counted.
 */
export function cursorAt(text: string, from: number, to: number): Cursor {
  const lastSelected = to > from && text[to - 1] === "\n" ? to - 1 : to;
  return { line: lineOf(text, to), col: to - lineStart(text, to) + 1, fromLine: lineOf(text, from), toLine: Math.max(lineOf(text, from), lineOf(text, lastSelected)) };
}

/** Tab and Shift+Tab: spaces to the next stop, or one level in or out for every line a selection touches. */
export function indentEdit(text: string, from: number, to: number, outdent: boolean): TextEdit {
  const multiLine = text.slice(from, to).includes("\n");
  if (!outdent && !multiLine) {
    const pad = INDENT - ((from - lineStart(text, from)) % INDENT);
    return { text: text.slice(0, from) + " ".repeat(pad) + text.slice(to), from: from + pad, to: from + pad };
  }
  const first = lineStart(text, from);
  const lastSelected = to > from && text[to - 1] === "\n" ? to - 1 : to;
  const endOfBlock = text.indexOf("\n", lastSelected);
  const last = endOfBlock === -1 ? text.length : endOfBlock;
  const lines = text.slice(first, last).split("\n");
  let firstDelta = 0;
  let total = 0;
  const changed = lines.map((line, index) => {
    let delta = 0;
    let next = line;
    if (!outdent) {
      if (line.trim() !== "") {
        next = " ".repeat(INDENT) + line;
        delta = INDENT;
      }
    } else {
      const lead = /^ {0,4}|^\t/.exec(line)?.[0].length ?? 0;
      next = line.slice(lead);
      delta = -lead;
    }
    if (index === 0) firstDelta = delta;
    total += delta;
    return next;
  });
  const clampedFrom = Math.max(first, from + firstDelta);
  return { text: text.slice(0, first) + changed.join("\n") + text.slice(last), from: clampedFrom, to: Math.max(clampedFrom, to + total) };
}

/** Enter: a new line that keeps the current line's indentation, one level deeper after an opening bracket. */
export function newlineEdit(text: string, from: number, to: number): TextEdit {
  const start = lineStart(text, from);
  const indent = /^[ \t]*/.exec(text.slice(start, from))?.[0] ?? "";
  const before = text.slice(0, from).trimEnd();
  const opens = /[{([:]$/.test(before) && text.slice(start, from).trim() !== "";
  const closes = /^[})\]]/.test(text.slice(to).trimStart()) && text[to] !== "\n";
  const deeper = opens ? " ".repeat(INDENT) : "";
  if (opens && closes) {
    // Between a pair: the closer drops to its own line at the original indentation.
    const inserted = `\n${indent}${deeper}`;
    return { text: `${text.slice(0, from)}${inserted}\n${indent}${text.slice(to)}`, from: from + inserted.length, to: from + inserted.length };
  }
  const inserted = `\n${indent}${deeper}`;
  return { text: text.slice(0, from) + inserted + text.slice(to), from: from + inserted.length, to: from + inserted.length };
}
