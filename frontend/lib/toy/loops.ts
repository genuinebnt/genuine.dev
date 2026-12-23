import type { AnyNode, Node } from "acorn";

const SCRIPT = /(<script\b[^>]*>)([\s\S]*?)(<\/script\s*>)/gi;

const HANDLER = /(\son[a-z]+\s*=\s*)("[^"]*"|'[^']*')/gi;

type Insertion = { at: number; text: string };

const isNode = (value: unknown): value is Node => typeof (value as Node | null)?.type === "string";

function everyLoop(node: Node, found: (loop: AnyNode) => void) {
  if (["WhileStatement", "DoWhileStatement", "ForStatement"].includes(node.type)) found(node as AnyNode);
  for (const part of Object.values(node)) {
    for (const each of Array.isArray(part) ? part : [part]) if (isNode(each)) everyLoop(each, found);
  }
}

/** One script with `$turn()` asked in the condition of every loop; as it was when it cannot be read, because the browser then says why. */
function guarded(code: string, parse: typeof import("acorn").parse, sourceType: "module" | "script" = "script"): string {
  const insertions: Insertion[] = [];
  try {
    everyLoop(parse(code, { ecmaVersion: "latest", sourceType, allowReturnOutsideFunction: true }), (loop) => {
      if (loop.type !== "ForStatement" && loop.type !== "WhileStatement" && loop.type !== "DoWhileStatement") return;
      if (loop.test) insertions.push({ at: loop.test.start, text: "$turn() && (" }, { at: loop.test.end, text: ")" });
      // `for (;;)`: the place between its first two semicolons.
      else if (loop.type === "ForStatement") insertions.push({ at: code.indexOf(";", loop.init?.end ?? loop.start) + 1, text: "$turn()" });
    });
  } catch {
    return code;
  }
  return insertions.sort((a, b) => b.at - a.at).reduce((text, { at, text: added }) => text.slice(0, at) + added + text.slice(at), code);
}

const ENTITIES: [entity: string, sign: string][] = [["&lt;", "<"], ["&gt;", ">"], ["&quot;", '"'], ["&#39;", "'"], ["&amp;", "&"]];
const read = (value: string) => ENTITIES.reduce((text, [entity, sign]) => text.replaceAll(entity, sign), value);
const written = (value: string) => ENTITIES.toReversed().reduce((text, [entity, sign]) => text.replaceAll(sign, entity), value);

/**
 * The toy with `$turn()` asked at every turn of every loop in its scripts and handlers, which stops one that has no end (`inside.ts`). A frame may
 * share its thread with the page around it, and then such a loop would freeze both.
 */
export async function withEndingLoops(source: string): Promise<string> {
  if (!/\b(?:while|for)\b/.test(source)) return source;
  const { parse } = await import("acorn");
  let out = "";
  let from = 0;
  const markup = (text: string) => text.replace(HANDLER, (_, name: string, quoted: string) => `${name}"${written(guarded(read(quoted.slice(1, -1)), parse))}"`);
  for (const { 0: whole, 1: open, 2: code, 3: close, index } of source.matchAll(SCRIPT)) {
    out += markup(source.slice(from, index)) + open + guarded(code, parse, /\btype\s*=\s*["']?module/i.test(open) ? "module" : "script") + close;
    from = index + whole.length;
  }
  return out + markup(source.slice(from));
}
