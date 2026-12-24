import type katexType from "katex";

type Katex = typeof katexType;

/** What opens a group of its own in TeX, and what closes it. */
const OPENS = /^\\(?:left|begin)$/;
const CLOSES = /^\\(?:right|end)$/;
const WIDE_SPACE = /^\\q?quad$/;
const SPACE = /^(?:\s|\\[,:;! ])$/;

/**
 * A display formula cut where its writer left a wide space: `BDP = bandwidth × RTT, \qquad throughput ≤ window / RTT` says two things
 * side by side, and a narrow screen shows one under the other. A space inside a group belongs to that group.
 *
 * TeX breaks a line only after a sign, so a long list of arguments could not be broken at all: each comma that has a space after it
 * is a place to break as well.
 */
export function formulaParts(tex: string): string[] {
  const parts = [""];
  let depth = 0;
  let afterComma = false;
  let spaced = false;
  for (const [token] of tex.matchAll(/\\(?:[a-zA-Z]+|[\s\S])|[\s\S]/g)) {
    if (token === "{" || OPENS.test(token)) depth += 1;
    if (token === "}" || CLOSES.test(token)) depth -= 1;
    // A row of its own (`\\`) or a column (`&`) makes the whole formula one table.
    if (depth === 0 && (token === "\\\\" || token === "&")) return [tex];
    const wide = depth === 0 && WIDE_SPACE.test(token);
    if (afterComma && SPACE.test(token)) spaced = true;
    else {
      if (afterComma && spaced && !wide) parts[parts.length - 1] += "\\allowbreak ";
      afterComma = depth === 0 && token === ",";
      spaced = false;
    }
    if (wide) parts.push("");
    else parts[parts.length - 1] += token;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}

/** The formula's HTML. TeX that cannot be drawn is shown as it is written. */
export function formulaHtml(katex: Katex, tex: string, displayMode: boolean): string {
  const parts = displayMode ? formulaParts(tex) : [tex];
  return parts.map((part) => katex.renderToString(part, { displayMode, throwOnError: false })).join("");
}
