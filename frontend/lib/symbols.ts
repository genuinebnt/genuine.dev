/**
 * Code names across a series (M263): where an earlier part of a series defined a function or type the reader meets in
 * a later one. Works on the text of the code blocks, so it needs no language server: a definition is a line that
 * starts with a keyword the common languages share, followed by the name.
 */

const DEFINITION = /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:unsafe\s+)?(?:fn|func|function|def|struct|enum|trait|class|interface|type|impl|const|static)\s+(?:<[^>]*>\s*)?([A-Za-z_][A-Za-z0-9_]*)/;

/** How many lines of a definition the card shows. */
export const SNIPPET_LINES = 4;

export type Definition = { name: string; snippet: string };

/** The names a block of code defines, each with its first lines; the first definition of a name wins. */
export function definitionsIn(lines: readonly string[]): Definition[] {
  const found = new Map<string, Definition>();
  lines.forEach((line, i) => {
    const name = DEFINITION.exec(line)?.[1];
    if (!name || found.has(name)) return;
    const body = lines.slice(i, i + SNIPPET_LINES);
    // Stop at the line that closes the definition, so the card does not run into the next one.
    const end = body.findIndex((text, k) => k > 0 && /^\s*\}\s*$/.test(text) && !/^\s+\}/.test(text));
    found.set(name, { name, snippet: dedent(end > 0 ? body.slice(0, end + 1) : body).join("\n") });
  });
  return [...found.values()];
}

function dedent(lines: string[]): string[] {
  const indents = lines.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)?.[0].length ?? 0);
  const cut = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(cut));
}

export type PartCode = { slug: string; title: string; part: number; definitions: Definition[] };

/** The nearest earlier part that defines `name`, searching from the part just before the reader's, or null. */
export function definedEarlier(name: string, parts: readonly PartCode[]): { part: PartCode; definition: Definition } | null {
  for (let i = parts.length - 1; i >= 0; i--) {
    const definition = parts[i].definitions.find((d) => d.name === name);
    if (definition) return { part: parts[i], definition };
  }
  return null;
}
