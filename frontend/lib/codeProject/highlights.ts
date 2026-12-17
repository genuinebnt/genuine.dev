const NAME = "cp-hit";

interface HighlightRegistry {
  set(name: string, highlight: unknown): void;
  delete(name: string): void;
}

function registry(): HighlightRegistry | null {
  const css = (globalThis as { CSS?: { highlights?: HighlightRegistry } }).CSS;
  return css?.highlights && typeof Highlight === "function" ? css.highlights : null;
}

/** The text node and offset where character `at` of `root`'s text sits. */
function locate(root: Node, at: number): { node: Text; offset: number } | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let seen = 0;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const length = node.data.length;
    if (at <= seen + length) return { node, offset: at - seen };
    seen += length;
  }
  return null;
}

/**
 * Marks the columns `start` to `end` of a code line with the browser's own highlight, so the
 * highlighted tokens are left untouched. Where the browser has no such thing the line is lit
 * anyway and nothing is marked.
 */
export function markMatch(line: HTMLElement, start: number, end: number): void {
  const highlights = registry();
  if (!highlights) return;
  const text = line.querySelector(".tx");
  const from = text && locate(text, start);
  const to = text && locate(text, end);
  if (!from || !to) return clearMatch();
  const range = new Range();
  range.setStart(from.node, from.offset);
  range.setEnd(to.node, to.offset);
  highlights.set(NAME, new Highlight(range));
}

export function clearMatch(): void {
  registry()?.delete(NAME);
}
