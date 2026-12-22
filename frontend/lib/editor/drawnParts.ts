/**
 * Which box of a drawn Mermaid diagram belongs to which line of its source, so the code window can light the box being
 * written and take a click on a box to its line. A name counts only when the drawing has a box for it, so the words of
 * an arrow or a keyword never pass for one.
 */

/** Mermaid's ids: `mermaid-3-flowchart-C-2`, `mermaid-3-classId-Cache-0`, `mermaid-3-state-Idle-1`. */
const DRAWN_ID = /(?:^|-)(?:flowchart|classId|state)-(.+)-\d+$/;

/** The name a drawn box has in the source, from the box's id; `null` for a drawing whose boxes cannot be told apart. */
export const partName = (id: string): string | null => DRAWN_ID.exec(id)?.[1] ?? null;

/** Quoted words, the words on an arrow and the words inside a box: labels, whose words are not names. */
const LABEL_OR_NAME = /"[^"]*"|\|[^|]*\||\[[^\]]*\]+|\([^)]*\)+|\{[^}]*\}+|%%.*|([A-Za-z0-9_]+)/g;

function namesOn(line: string, drawn: ReadonlySet<string>): { name: string; at: number }[] {
  return [...line.matchAll(LABEL_OR_NAME)].flatMap(({ 1: name, index }) => (name && drawn.has(name) ? [{ name, at: index }] : []));
}

/** The box the cursor is in, at `column` (from 0) of `line`: the last one named before it, else the line's first. */
export function partAt(line: string, column: number, drawn: ReadonlySet<string>): string | null {
  const names = namesOn(line, drawn);
  return (names.findLast(({ at }) => at < column) ?? names[0])?.name ?? null;
}

/** Where a box is first named: its line and the column just after its name, both from 1. */
export function placeOfPart(source: string, name: string): { line: number; column: number } | null {
  const only = new Set([name]);
  for (const [index, line] of source.split("\n").entries()) {
    const [first] = namesOn(line, only);
    if (first) return { line: index + 1, column: first.at + name.length + 1 };
  }
  return null;
}

/** A directive's body without its fence lines: what Mermaid itself is given. */
export function fencedBody(source: string): string {
  const lines = source.split("\n");
  const end = lines.findLastIndex((line) => /^:{3,}\s*$/.test(line));
  return lines.slice(1, end > 0 ? end : undefined).join("\n");
}
