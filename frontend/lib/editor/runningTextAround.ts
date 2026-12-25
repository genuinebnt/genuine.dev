import type { Node } from "@tiptap/pm/model";

/** How many blocks on either side are about a figure, when no heading comes first. */
const NEARBY = 6;
const RUNNING = new Set(["paragraph", "bulletList", "orderedList", "blockquote"]);

/** The running text on either side of the block at `pos`, one block to a line, up to the next heading. */
export function runningTextAround(doc: Node, pos: number): string {
  const index = doc.resolve(pos).index(0);
  const side = (step: 1 | -1) => {
    const found: string[] = [];
    for (let n = 1; n <= NEARBY; n += 1) {
      const block = doc.maybeChild(index + n * step);
      if (!block || block.type.name === "heading") break;
      if (RUNNING.has(block.type.name)) found.push(block.textBetween(0, block.content.size, "\n"));
    }
    return found;
  };
  return [...side(-1).reverse(), ...side(1)].join("\n");
}
