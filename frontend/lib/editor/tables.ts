import { DOMParser, type Fragment, type Node, type ResolvedPos, type Schema } from "@tiptap/pm/model";

/** The position just after the table whose cell holds `$pos`, or null outside a cell. */
export function afterTableAt($pos: ResolvedPos): number | null {
  for (let depth = $pos.depth; depth > 0; depth -= 1) if ($pos.node(depth).type.name === "table") return $pos.after(depth);
  return null;
}

/** The words of `content` as a table cell holds them: a paragraph for each line, whatever blocks they were in. */
export function linesOf(content: Fragment, schema: Schema): Node[] {
  const lines: Node[] = [];
  const line = (words?: Fragment | Node | null) => lines.push(schema.nodes.paragraph.create(null, words));
  content.descendants((node) => {
    if (node.type.spec.code) node.textContent.split("\n").forEach((code) => line(code ? schema.text(code) : null));
    else if (node.isTextblock) line(node.content);
    return !node.isTextblock;
  });
  return lines;
}

/** Reads a cell of a pasted HTML table. Left to itself the parser would end the table at the first list or inner table in a cell. */
export function cellFromHtml(dom: HTMLElement, schema: Schema): Fragment {
  return schema.topNodeType.create(null, linesOf(DOMParser.fromSchema(schema).parse(dom).content, schema)).content;
}
