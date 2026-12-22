/** A run of a one-line text (a post's lead): plain words, or what stood between backticks. */
export type TextPart = { text: string; code: boolean };

/** Splits a line at its backtick pairs, so `<code>` can stand for them. A backtick without a partner stays as typed. */
export function codeParts(line: string): TextPart[] {
  const parts: TextPart[] = [];
  let done = 0;
  for (const span of line.matchAll(/`([^`]+)`/g)) {
    if (span.index > done) parts.push({ text: line.slice(done, span.index), code: false });
    parts.push({ text: span[1], code: true });
    done = span.index + span[0].length;
  }
  if (done < line.length) parts.push({ text: line.slice(done), code: false });
  return parts;
}

/** The same line for a place that shows plain text only: a page description, a card of another site. */
export const withoutBackticks = (line: string): string => line.replaceAll("`", "");
