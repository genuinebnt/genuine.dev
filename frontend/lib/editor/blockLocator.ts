/**
 * Locating a markdown line inside the rich editor.
 *
 * The editor is a TipTap document, not a text buffer, so a line number from the
 * renderer (or the outline) has no position to jump to. But every `:::` directive is
 * stored as an atom node carrying its own raw `source`, and code fences keep their
 * text — so a line can be resolved to the *block that contains it*, then matched
 * against the document by source.
 *
 * `occurrence` disambiguates identical blocks: the 2nd `:::rainbow` in the
 * markdown is the 2nd one in the document.
 */

export type BlockKind = "directive" | "code";

export interface LocatedBlock {
  kind: BlockKind;
  /** Directive name (`callout`, `timeline`, …); empty for a code fence. */
  name: string;
  /** Raw source, fences included for directives; inner text for code. */
  source: string;
  /** 0-based index among blocks of the same kind and name. */
  occurrence: number;
  startLine: number;
  endLine: number;
}

/** Every top-level `:::` directive and ``` code fence, in source order. */
export function topLevelBlocks(markdown: string): LocatedBlock[] {
  const lines = markdown.split("\n");
  const blocks: LocatedBlock[] = [];
  const seen = new Map<string, number>();

  let index = 0;
  while (index < lines.length) {
    const trimmed = lines[index].trim();

    if (trimmed.startsWith(":::") && trimmed !== ":::") {
      const start = index;
      let depth = 1;
      index += 1;
      while (index < lines.length && depth > 0) {
        const inner = lines[index].trim();
        if (inner === ":::") depth -= 1;
        else if (inner.startsWith(":::")) depth += 1;
        index += 1;
      }
      const name = trimmed.slice(3).trim().split(/\s+/)[0] ?? "";
      push(blocks, seen, "directive", name, lines.slice(start, index).join("\n"), start + 1, index);
      continue;
    }

    if (trimmed.startsWith("```")) {
      const start = index;
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith("```")) index += 1;
      index += 1; // closing fence
      const inner = lines.slice(start + 1, Math.min(index - 1, lines.length)).join("\n");
      push(blocks, seen, "code", "", inner, start + 1, index);
      continue;
    }

    index += 1;
  }
  return blocks;
}

function push(
  blocks: LocatedBlock[],
  seen: Map<string, number>,
  kind: BlockKind,
  name: string,
  source: string,
  startLine: number,
  endLine: number,
) {
  // Occurrence is counted per kind+name, not per exact source: the editor holds a
  // re-serialized copy of a directive, which need not match the markdown byte for byte.
  const key = `${kind} ${name}`;
  const occurrence = seen.get(key) ?? 0;
  seen.set(key, occurrence + 1);
  blocks.push({ kind, name, source, occurrence, startLine, endLine });
}

/**
 * The block containing `line` (1-based), or `null` when the line is ordinary prose.
 * A diagnostic often points *inside* a block — a bad `:::timeline` entry, say — so the
 * enclosing block is what the author needs to be taken to.
 */
export function blockAtLine(markdown: string, line: number): LocatedBlock | null {
  return topLevelBlocks(markdown).find((b) => line >= b.startLine && line <= b.endLine) ?? null;
}

/** How a diagnostic should refer to this block, e.g. "`:::timeline`" or "a code block". */
export function blockLabel(block: LocatedBlock): string {
  return block.kind === "code" ? "a code block" : `\`:::${block.name}\``;
}
