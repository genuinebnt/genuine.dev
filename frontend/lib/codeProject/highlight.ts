import type { Element, ElementContent, Root } from "hast";
import { common, createLowlight } from "lowlight";
import { escapeLine } from "./lineMarks";

const lowlight = createLowlight(common);

/** A Mermaid diagram in the editor's code window. Not a language of `languageFor`: the site shows such a file without colours. */
export const DIAGRAM_LANGUAGE = "mermaid";
lowlight.register(DIAGRAM_LANGUAGE, () => ({
  name: DIAGRAM_LANGUAGE,
  contains: [
    { scope: "comment", begin: /%%/, end: /$/ },
    { scope: "meta", begin: /^:::.*$/ },
    { scope: "string", begin: /\|[^|\n]*\|/ },
    { scope: "string", begin: /"[^"\n]*"/ },
    { scope: "keyword", begin: /^\s*(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|mindmap|timeline|subgraph|direction|participant|actor|loop|alt|else|opt|note|class|state|style|classDef|end)\b/ },
    // The words in a box are the box's label, not another box.
    { begin: /[[({]+[^\])}\n]*[\])}]+/ },
    { scope: "title", begin: /\b[A-Za-z_]\w*(?=\s*(?:[[({>]|-->|---|-\.|==|--|$|&|;|:))/ },
  ],
}));

/** What the fence language of a file with no `language` is, from its name, for the languages lowlight knows. */
const BY_EXTENSION: Record<string, string> = {
  rs: "rust", py: "python", js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript", ts: "typescript", tsx: "typescript",
  go: "go", toml: "ini", ini: "ini", json: "json", yml: "yaml", yaml: "yaml", md: "markdown", sh: "bash", bash: "bash", zsh: "bash",
  html: "xml", xml: "xml", svg: "xml", css: "css", scss: "scss", sql: "sql", c: "c", h: "c", cpp: "cpp", cc: "cpp", hpp: "cpp",
  java: "java", kt: "kotlin", rb: "ruby", php: "php", swift: "swift", cs: "csharp", lua: "lua", diff: "diff", patch: "diff",
};

/** The language to highlight a file in: its fence token when lowlight knows it, else by extension, else none. */
export function languageFor(path: string, language: string): string | null {
  const token = language.trim().toLowerCase();
  if (token && token !== DIAGRAM_LANGUAGE && lowlight.registered(token)) return token;
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  if (name === "dockerfile") return lowlight.registered("dockerfile") ? "dockerfile" : null;
  if (name === "makefile") return lowlight.registered("makefile") ? "makefile" : null;
  const extension = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1) : "";
  const guessed = BY_EXTENSION[extension];
  return guessed && lowlight.registered(guessed) ? guessed : null;
}

/**
 * The code as one well-formed HTML string per line. A token that runs over several lines (a block comment,
 * a template string) is closed at each line end and opened again on the next, so every line stands alone and
 * can carry its own background.
 */
export function highlightLines(code: string, language: string | null): string[] {
  const plain = code.split("\n");
  if (!language) return plain.map(escapeLine);
  let tree: Root;
  try {
    tree = lowlight.highlight(language, code);
  } catch {
    return plain.map(escapeLine);
  }
  const lines: string[] = [""];
  const walk = (nodes: readonly ElementContent[], classes: readonly string[]) => {
    for (const node of nodes) {
      if (node.type === "text") {
        node.value.split("\n").forEach((part, i) => {
          if (i > 0) lines.push("");
          if (part !== "") lines[lines.length - 1] += classes.reduceRight((inner, name) => `<span class="${name}">${inner}</span>`, escapeLine(part));
        });
      } else if (node.type === "element") {
        const own = classNames(node);
        walk(node.children, own ? [...classes, own] : classes);
      }
    }
  };
  walk(tree.children as ElementContent[], []);
  return lines;
}

function classNames(node: Element): string {
  const value = node.properties?.className;
  return Array.isArray(value) ? value.join(" ") : typeof value === "string" ? value : "";
}
