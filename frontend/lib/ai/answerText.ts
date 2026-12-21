// What an AI reply is before it is drawn: the text a streamed answer holds back until it is whole, and the references a
// reader's answer turns into links. Pure functions, so the rules (board 39, M434) are checked without a browser.

import type { Heading } from "../api";
import { answerParts } from "../companion/answer";

const FENCE = /^\s*(`{3,}|~{3,})/;
const DIRECTIVE_OPEN = /^\s*(:{3,})\s*[A-Za-z][\w-]*/;
const DIRECTIVE_CLOSE = /^\s*(:{3,})\s*$/;

/** An answer split where a `:::` block is still being written: what can be drawn now, and the plain lines waiting for the closing line. */
export type SettledAnswer = { ready: string; held: string };

/**
 * While an answer streams, an unclosed `:::` block would flicker into a box and out as its lines arrive. This returns the text
 * up to the first block that has not closed yet as `ready`, and that block's lines so far as `held`. An unclosed code fence is
 * not held: it reads as code growing, which is how a fence draws anyway. Colons inside a fence are code, not a block.
 */
export function settleDirectives(text: string): SettledAnswer {
  const lines = text.split("\n");
  const open: { colons: number; line: number }[] = [];
  let fence: string | null = null;
  lines.forEach((line, index) => {
    const quote = FENCE.exec(line);
    if (fence) {
      if (quote && quote[1][0] === fence[0] && quote[1].length >= fence.length && line.trim() === quote[1]) fence = null;
      return;
    }
    if (quote) {
      fence = quote[1];
      return;
    }
    const close = DIRECTIVE_CLOSE.exec(line);
    if (close) {
      if (open.length && close[1].length >= open[open.length - 1].colons) open.pop();
      return;
    }
    const start = DIRECTIVE_OPEN.exec(line);
    if (start) open.push({ colons: start[1].length, line: index });
  });
  if (!open.length) return { ready: text, held: "" };
  const from = open[0].line;
  return { ready: lines.slice(0, from).join("\n"), held: lines.slice(from).join("\n") };
}

/**
 * A reader's answer cites a section as "[§ Heading]" and another post as "[Title](/writing/slug)". Turns the references that name
 * something real into Markdown links the renderer draws, and leaves the rest as the words the model wrote, so nothing links to a
 * made-up section.
 */
export function referencesToMarkdown(text: string, headings: Heading[]): string {
  return answerParts(text, headings)
    .map((part) => ("cite" in part ? `[§ ${part.cite}](#${part.id})` : "link" in part ? `[${part.link}](${part.href})` : part.text))
    .join("");
}
