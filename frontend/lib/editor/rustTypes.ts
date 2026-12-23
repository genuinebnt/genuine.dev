/**
 * "Types to diagram" (AGENT-PLAN §64.3): Rust structs and enums read by a small hand parser and drawn as a Mermaid class
 * diagram. Nothing here asks a model: the diagram says only what the declarations say, and what the parser cannot read is
 * named in `notes` rather than guessed at. No React and no editor.
 */

import { loadMermaid } from "../loadMermaid";

export type RustField = { name: string; type: string };

export type RustVariant = { name: string; shape: "unit" | "tuple" | "named"; fields: RustField[] };

export type RustType =
  | { kind: "struct"; name: string; generics: string[]; fields: RustField[] }
  | { kind: "enum"; name: string; generics: string[]; variants: RustVariant[] };

export type ParsedTypes = { types: RustType[]; notes: string[] };

/** More than this many types is a module, not a figure; the card says how many were left out. */
export const MAX_TYPES = 24;

/** Line and block comments (block ones nest, as in Rust) replaced by spaces, and strings blanked, so braces inside them never count. */
function withoutCommentsAndStrings(source: string): string {
  let out = "";
  let depth = 0;
  for (let i = 0; i < source.length; i += 1) {
    const two = source.slice(i, i + 2);
    if (depth > 0) {
      if (two === "/*") {
        depth += 1;
        i += 1;
      } else if (two === "*/") {
        depth -= 1;
        i += 1;
      }
      out += source[i] === "\n" ? "\n" : " ";
    } else if (two === "/*") {
      depth = 1;
      i += 1;
      out += "  ";
    } else if (two === "//") {
      while (i < source.length && source[i] !== "\n") i += 1;
      out += "\n";
    } else if (source[i] === '"') {
      i += 1;
      while (i < source.length && source[i] !== '"') i += source[i] === "\\" ? 2 : 1;
      out += '""';
    } else {
      out += source[i];
    }
  }
  return out;
}

/** The text with every `#[...]` and `#![...]` attribute removed (they nest brackets), so `#[derive(Debug)]` is not read as code. */
function withoutAttributes(source: string): string {
  let out = "";
  for (let i = 0; i < source.length; i += 1) {
    if (source[i] === "#" && /^#!?\[/.test(source.slice(i, i + 3))) {
      let depth = 0;
      let j = source.indexOf("[", i);
      for (; j < source.length; j += 1) {
        if (source[j] === "[") depth += 1;
        if (source[j] === "]" && (depth -= 1) === 0) break;
      }
      i = j;
      out += " ";
    } else {
      out += source[i];
    }
  }
  return out;
}

const OPENERS = new Set(["<", "(", "[", "{"]);
const CLOSERS = new Set([">", ")", "]", "}"]);

/**
 * The index just past the bracket that closes the one at `start`. Angle brackets count, but the `->` of a function type does
 * not close one. Returns -1 when the brackets never balance.
 */
function closingAfter(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i += 1) {
    const char = text[i];
    if (char === "-" && text[i + 1] === ">") {
      i += 1;
    } else if (OPENERS.has(char)) {
      depth += 1;
    } else if (CLOSERS.has(char) && (depth -= 1) === 0) {
      return i + 1;
    }
  }
  return -1;
}

/** Splits at commas that are not inside any bracket. */
function splitTopLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === "-" && text[i + 1] === ">") i += 1;
    else if (OPENERS.has(char)) depth += 1;
    else if (CLOSERS.has(char)) depth -= 1;
    else if (char === "," && depth === 0) {
      parts.push(text.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(text.slice(from));
  return parts.map((part) => part.trim()).filter(Boolean);
}

const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
const withoutVisibility = (text: string) => text.replace(/^pub(\s*\([^)]*\))?\s+/, "");

function readFields(body: string, tuple: boolean): RustField[] {
  return splitTopLevel(body).map((part, index) => {
    const clean = tidy(withoutVisibility(part));
    if (tuple) return { name: String(index), type: clean };
    const colon = clean.indexOf(":");
    return { name: clean.slice(0, colon).trim(), type: tidy(clean.slice(colon + 1)) };
  });
}

function readVariants(body: string): RustVariant[] {
  return splitTopLevel(body).map((part) => {
    const clean = tidy(part.replace(/=.*$/s, ""));
    const name = /^[A-Za-z_]\w*/.exec(clean)?.[0] ?? clean;
    const rest = clean.slice(name.length).trim();
    if (rest.startsWith("(")) return { name, shape: "tuple", fields: readFields(rest.slice(1, closingAfter(rest, 0) - 1), true) };
    if (rest.startsWith("{")) return { name, shape: "named", fields: readFields(rest.slice(1, closingAfter(rest, 0) - 1), false) };
    return { name, shape: "unit", fields: [] };
  });
}

/** The names of a declaration's generic parameters, without bounds, defaults or lifetimes: `<'a, T: Clone, const N: usize>` gives `T`, `N`. */
function genericNames(list: string): string[] {
  return splitTopLevel(list)
    .filter((part) => !part.startsWith("'"))
    .map((part) => /^(?:const\s+)?([A-Za-z_]\w*)/.exec(part)?.[1] ?? "")
    .filter(Boolean);
}

const DECLARATION = /(?:^|[\s;{}])(?:pub(?:\s*\([^)]*\))?\s+)?(struct|enum|union)\s+([A-Za-z_]\w*)/g;

/**
 * Reads every struct and enum declared in `source`. A `union` is named in the notes and left out; a declaration whose
 * brackets do not balance (a half-selected block) is left out and named too.
 */
export function parseRustTypes(source: string): ParsedTypes {
  const text = withoutAttributes(withoutCommentsAndStrings(source));
  const types: RustType[] = [];
  const notes: string[] = [];
  for (const match of text.matchAll(DECLARATION)) {
    const [, keyword, name] = match;
    if (keyword === "union") {
      notes.push(`union ${name} is not drawn`);
      continue;
    }
    let cursor = (match.index ?? 0) + match[0].length;
    let generics: string[] = [];
    while (/\s/.test(text[cursor] ?? "")) cursor += 1;
    if (text[cursor] === "<") {
      const end = closingAfter(text, cursor);
      if (end < 0) {
        notes.push(`${name} is cut off in the generics`);
        continue;
      }
      generics = genericNames(text.slice(cursor + 1, end - 1));
      cursor = end;
    }
    // A where clause sits between the generics and the body; the body is the first opening brace or tuple.
    const rest = text.slice(cursor);
    const opener = /[{(;]/.exec(rest);
    const bodyAt = opener ? cursor + opener.index : -1;
    if (!opener || opener[0] === ";") {
      types.push(keyword === "enum" ? { kind: "enum", name, generics, variants: [] } : { kind: "struct", name, generics, fields: [] });
      continue;
    }
    const end = closingAfter(text, bodyAt);
    if (end < 0) {
      notes.push(`${name} is cut off: its brackets never close`);
      continue;
    }
    const body = text.slice(bodyAt + 1, end - 1);
    if (keyword === "enum") types.push({ kind: "enum", name, generics, variants: readVariants(body) });
    else types.push({ kind: "struct", name, generics, fields: readFields(body, opener[0] === "(") });
  }
  if (types.length > MAX_TYPES) {
    notes.push(`${types.length - MAX_TYPES} more types are not drawn: select fewer`);
    types.length = MAX_TYPES;
  }
  return { types, notes };
}

/**
 * A Rust type as Mermaid can print it in a class box: lifetimes, references and `dyn` dropped, angle brackets as `~`,
 * arrays and slices named, anything Mermaid's grammar rejects (`;`, `*`, `'`) replaced by words.
 */
export function mermaidType(type: string): string {
  return tidy(
    type
      .replace(/'\w+\s*/g, "")
      .replace(/&\s*(mut\s+)?/g, "")
      .replace(/\*\s*(const|mut)\s+/g, "")
      .replace(/\bdyn\s+|\bimpl\s+/g, "")
      .replace(/\[\s*([^;\]]+?)\s*;\s*[^\]]+\]/g, "Array~$1~")
      .replace(/\[\s*([^\]]+?)\s*\]/g, "Slice~$1~")
      .replace(/^\(\s*\)$/, "Unit")
      .replace(/(?<![\w)])\(\s*([^()]*)\)/g, "Tuple~$1~")
      .replace(/->/g, "to")
      .replace(/::/g, ".")
      .replace(/[<>]/g, "~")
      .replace(/\s*\+\s*/g, ", ")
      .replace(/[;*'?]/g, ""),
  );
}

const members = (fields: RustField[], tuple: boolean) => fields.map((field) => `    +${tuple ? `field${field.name}` : field.name}: ${mermaidType(field.type)}`);

function variantLine(variant: RustVariant): string {
  if (variant.shape === "unit") return `    ${variant.name}`;
  const inner = variant.fields.map((field) => (variant.shape === "named" ? `${field.name}: ${mermaidType(field.type)}` : mermaidType(field.type))).join(", ");
  return `    ${variant.name}(${inner})`;
}

/** Every identifier in a type, for finding which other declared type a field points at. */
const identifiers = (type: string) => type.match(/[A-Za-z_]\w*/g) ?? [];

/** `Owner --> Target : field` lines for every field or variant payload that names another type of the same selection. */
function relations(types: RustType[]): string[] {
  const known = new Set(types.map((type) => type.name));
  const seen = new Set<string>();
  const lines: string[] = [];
  const add = (owner: string, type: string, label: string) => {
    for (const id of new Set(identifiers(type))) {
      const line = `  ${owner} --> ${id} : ${label}`;
      if (known.has(id) && id !== owner && !seen.has(line)) {
        seen.add(line);
        lines.push(line);
      }
    }
  };
  for (const type of types) {
    if (type.kind === "struct") for (const field of type.fields) add(type.name, field.type, /^\d+$/.test(field.name) ? `field${field.name}` : field.name);
    else for (const variant of type.variants) for (const field of variant.fields) add(type.name, field.type, variant.name);
  }
  return lines;
}

/** The class diagram for the parsed types, as Mermaid source (no fence, no `:::mermaid`). */
export function classDiagram(types: RustType[]): string {
  const lines = ["classDiagram"];
  for (const type of types) {
    const heading = `  class ${type.name}${type.generics.length ? `~${type.generics.join(", ")}~` : ""} {`;
    lines.push(heading);
    if (type.kind === "enum") {
      lines.push("    <<enumeration>>", ...type.variants.map(variantLine));
    } else {
      lines.push(...members(type.fields, type.fields.length > 0 && /^\d+$/.test(type.fields[0].name)));
    }
    lines.push("  }");
  }
  lines.push(...relations(types));
  return lines.join("\n");
}

export type MermaidLint =
  | { ok: true }
  /** `unread`: the parser itself did not load, so nothing was learnt about the diagram. */
  | { ok: false; message: string; unread?: true };

/** Mermaid's own parser decides, not a rule list of ours: the source that would render on the page is the source that passes here. */
export async function lintMermaid(source: string): Promise<MermaidLint> {
  const mermaid = await loadMermaid().catch(() => null);
  if (!mermaid) return { ok: false, message: "the diagram checker did not load; reload the page to check it", unread: true };
  try {
    await mermaid.parse(source);
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, message: message.split("\n").slice(0, 3).join(" ").slice(0, 200) };
  }
}
