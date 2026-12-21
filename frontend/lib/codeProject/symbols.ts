/**
 * Symbols of a code project, read from the project's own files by a per-language scan. There is no language
 * server: names are matched as written, inside the project only, so hover, definitions and references are
 * honest about being "by name". Four families are understood (Rust, Python, Go, JavaScript and TypeScript);
 * any other file simply has no symbols.
 */

export type SymbolKind = "fn" | "method" | "type" | "impl" | "const";

export interface CodeSymbol {
  readonly name: string;
  readonly kind: SymbolKind;
  readonly file: string;
  /** 1-based first and last line of the declaration, body included. */
  readonly line: number;
  readonly endLine: number;
  /** The type or impl a method belongs to. */
  readonly container: string | null;
  /** The declaration line as written, trimmed, for hover and peek headings. */
  readonly signature: string;
  /** The comment right above it (or the docstring right under it), without comment marks. */
  readonly doc: string;
}

type Family = "rust" | "python" | "go" | "js";

const FAMILY_BY_EXTENSION: Record<string, Family> = {
  rs: "rust",
  py: "python",
  go: "go",
  js: "js",
  jsx: "js",
  mjs: "js",
  cjs: "js",
  ts: "js",
  tsx: "js",
};

function familyOf(path: string): Family | null {
  const dot = path.lastIndexOf(".");
  return dot < 0 ? null : (FAMILY_BY_EXTENSION[path.slice(dot + 1).toLowerCase()] ?? null);
}

interface Found {
  readonly name: string;
  readonly kind: SymbolKind;
  readonly container: string | null;
}

const JS_NOT_METHODS = new Set(["if", "for", "while", "switch", "catch", "return", "function", "else", "do", "with", "super", "await", "typeof"]);

/** What a single line declares, or `null`. `indent` is the leading whitespace width. */
function declaration(family: Family, text: string, indent: number): Found | null {
  let m: RegExpExecArray | null;
  switch (family) {
    case "rust":
      if ((m = /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:default\s+)?(?:const\s+)?(?:async\s+)?(?:unsafe\s+)?(?:extern\s+"[^"]*"\s+)?fn\s+(\w+)/.exec(text))) return { name: m[1], kind: indent > 0 ? "method" : "fn", container: null };
      if ((m = /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:struct|enum|trait|union|type|mod)\s+(\w+)/.exec(text))) return { name: m[1], kind: "type", container: null };
      if ((m = /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:const|static)\s+(?:mut\s+)?(\w+)\s*:/.exec(text))) return { name: m[1], kind: "const", container: null };
      if ((m = /^\s*(?:unsafe\s+)?impl(?:<[^>]*>)?\s+(?:[\w:<>, &']+?\s+for\s+)?(\w+)/.exec(text))) return { name: m[1], kind: "impl", container: null };
      return null;
    case "python":
      if ((m = /^\s*(?:async\s+)?def\s+(\w+)/.exec(text))) return { name: m[1], kind: indent > 0 ? "method" : "fn", container: null };
      if ((m = /^\s*class\s+(\w+)/.exec(text))) return { name: m[1], kind: "type", container: null };
      if (indent === 0 && (m = /^([A-Z_][A-Z0-9_]*)\s*(?::[^=]+)?=/.exec(text))) return { name: m[1], kind: "const", container: null };
      return null;
    case "go":
      if ((m = /^func\s+\(\s*\w*\s*\*?(\w+)[^)]*\)\s*(\w+)/.exec(text))) return { name: m[2], kind: "method", container: m[1] };
      if ((m = /^func\s+(\w+)/.exec(text))) return { name: m[1], kind: "fn", container: null };
      if ((m = /^type\s+(\w+)/.exec(text))) return { name: m[1], kind: "type", container: null };
      if ((m = /^(?:const|var)\s+(\w+)/.exec(text))) return { name: m[1], kind: "const", container: null };
      return null;
    case "js":
      if ((m = /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*(\w+)/.exec(text))) return { name: m[1], kind: "fn", container: null };
      if ((m = /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?(?:class|interface|enum)\s+(\w+)/.exec(text))) return { name: m[1], kind: "type", container: null };
      if ((m = /^\s*(?:export\s+)?type\s+(\w+)\s*(?:<[^>]*>)?\s*=/.exec(text))) return { name: m[1], kind: "type", container: null };
      if ((m = /^\s*(?:export\s+)?const\s+(\w+)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*(?::[^=]+)?=>/.exec(text))) return { name: m[1], kind: "fn", container: null };
      if ((m = /^\s*(?:export\s+)?const\s+([A-Z][A-Z0-9_]*)\s*(?::[^=]+)?=/.exec(text))) return { name: m[1], kind: "const", container: null };
      if (indent > 0 && (m = /^\s*(?:(?:public|private|protected|static|readonly|async|override|get|set)\s+)*(\w+)\s*(?:<[^>]*>)?\s*\([^)]*\)\s*(?::\s*[^{;]+)?\{\s*$/.exec(text)) && !JS_NOT_METHODS.has(m[1])) {
        return { name: m[1], kind: "method", container: null };
      }
      return null;
  }
}

const OPEN = "{";
const CLOSE = "}";

/** Last line of a brace-delimited declaration that starts on `start` (0-based); a declaration ended by `;` or without a body is one line. */
function braceEnd(lines: readonly string[], start: number): number {
  let depth = 0;
  let opened = false;
  for (let i = start; i < lines.length; i += 1) {
    const code = lines[i].replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`|\/\/.*$|#.*$/g, "");
    for (const ch of code) {
      if (ch === OPEN) {
        depth += 1;
        opened = true;
      } else if (ch === CLOSE) {
        depth -= 1;
        if (opened && depth <= 0) return i;
      }
    }
    // A signature with no body (`fn f();`, a type alias) ends at its semicolon before any brace opened.
    if (!opened && /;\s*$/.test(code)) return i;
    if (!opened && i - start > 6) return start;
  }
  return opened ? lines.length - 1 : start;
}

function indentEnd(lines: readonly string[], start: number, indent: number): number {
  let last = start;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (lines[i].trim() === "") continue;
    if (width(lines[i]) <= indent) break;
    last = i;
  }
  return last;
}

function width(line: string): number {
  const lead = /^[ \t]*/.exec(line)![0];
  return lead.replace(/\t/g, "    ").length;
}

/** The comment block right above `start` (0-based), marks stripped, or a Python docstring under it. */
function docFor(family: Family, lines: readonly string[], start: number, end: number): string {
  if (family === "python") {
    const next = lines.slice(start + 1, Math.min(end + 1, start + 6)).find((l) => l.trim() !== "");
    const m = next && /^\s*[rRuU]?("""|''')(.*?)(?:\1)?\s*$/.exec(next);
    return m ? m[2].trim() : "";
  }
  const out: string[] = [];
  for (let i = start - 1; i >= 0; i -= 1) {
    const t = lines[i].trim();
    const m = /^(?:\/\/[/!]?|#|\*\/?|\/\*+)\s?(.*?)(?:\*\/)?$/.exec(t);
    if (!m || t === "") break;
    // Attributes and decorators between the comment and the item do not break it.
    out.unshift(m[1]);
  }
  while (out.length > 0 && out[0] === "") out.shift();
  return out.join(" ").replace(/\s+/g, " ").trim();
}

/** Every symbol of one file, in order, with methods carrying the type or impl they sit in. */
export function scanSymbols(path: string, text: string): CodeSymbol[] {
  const family = familyOf(path);
  if (family === null) return [];
  const lines = text.split("\n");
  const found: CodeSymbol[] = [];
  lines.forEach((raw, i) => {
    const decl = declaration(family, raw, width(raw));
    if (!decl) return;
    const end = family === "python" ? indentEnd(lines, i, width(raw)) : braceEnd(lines, i);
    found.push({
      name: decl.name,
      kind: decl.kind,
      file: path,
      line: i + 1,
      endLine: end + 1,
      container: decl.container,
      signature: raw.trim().replace(/\s*\{\s*$/, "").slice(0, 100),
      doc: docFor(family, lines, i, end),
    });
  });
  // Nesting: a method belongs to the innermost impl or type that spans it.
  return found.map((s) => {
    if (s.container !== null || s.kind === "impl" || s.kind === "type" || s.kind === "const") return s;
    const owner = found.filter((o) => (o.kind === "impl" || o.kind === "type") && o.line < s.line && o.endLine >= s.endLine).sort((a, b) => b.line - a.line)[0];
    return owner ? { ...s, kind: "method" as const, container: owner.name } : s;
  });
}

/** The symbols that contain `line`, outermost first (an impl, then its method). */
export function outlineAt(symbols: readonly CodeSymbol[], line: number): CodeSymbol[] {
  return symbols.filter((s) => s.line <= line && line <= s.endLine).sort((a, b) => a.line - b.line || b.endLine - a.endLine);
}

/** The identifier under `offset` in `text`, with where it starts, or `null` between words. */
export function wordAt(text: string, offset: number): { word: string; start: number } | null {
  const isWord = (ch: string | undefined) => ch !== undefined && /[A-Za-z0-9_]/.test(ch);
  let start = offset;
  while (start > 0 && isWord(text[start - 1])) start -= 1;
  let end = offset;
  while (end < text.length && isWord(text[end])) end += 1;
  const word = text.slice(start, end);
  return word === "" || /^\d/.test(word) ? null : { word, start };
}

export interface Reference {
  readonly file: string;
  readonly line: number;
  /** The line's text, for the list. */
  readonly text: string;
  readonly start: number;
  readonly end: number;
  /** Whether this occurrence is the declaration itself. */
  readonly declaration: boolean;
}

/** The project's symbols by name, and every place a name is written. */
export class SymbolIndex {
  private readonly byName = new Map<string, CodeSymbol[]>();
  private readonly perFile = new Map<string, CodeSymbol[]>();

  constructor(private readonly files: readonly { path: string; text: string }[]) {
    for (const file of files) {
      const symbols = scanSymbols(file.path, file.text);
      this.perFile.set(file.path, symbols);
      for (const symbol of symbols) {
        if (symbol.kind === "impl") continue; // an impl is a heading in the outline, not a thing to jump to
        this.byName.set(symbol.name, [...(this.byName.get(symbol.name) ?? []), symbol]);
      }
    }
  }

  inFile(path: string): readonly CodeSymbol[] {
    return this.perFile.get(path) ?? [];
  }

  /** Where `name` is declared; types before functions, so `Ring` finds the struct, not an impl method named alike. */
  definitions(name: string): readonly CodeSymbol[] {
    const order: Record<SymbolKind, number> = { type: 0, fn: 1, const: 2, method: 3, impl: 4 };
    return [...(this.byName.get(name) ?? [])].sort((a, b) => order[a.kind] - order[b.kind]);
  }

  references(name: string): Reference[] {
    const declared = new Set((this.byName.get(name) ?? []).map((s) => `${s.file}:${s.line}`));
    const pattern = new RegExp(`(?<![A-Za-z0-9_])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9_])`, "g");
    const out: Reference[] = [];
    for (const file of this.files) {
      file.text.split("\n").forEach((text, i) => {
        for (const m of text.matchAll(pattern)) {
          out.push({ file: file.path, line: i + 1, text, start: m.index, end: m.index + name.length, declaration: declared.has(`${file.path}:${i + 1}`) });
        }
      });
    }
    return out;
  }
}
