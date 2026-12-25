/**
 * Every kind of block there is, with its one id and its one name (`render::catalogue::kinds`). Whatever shows a block's name, in the
 * editor, a menu or the assistant, reads it here, and whatever has to know what a block is asks `kindOf`.
 */

import catalogue from "./catalogue.generated.json";
import registry from "./directives.generated.json";

export type BlockKind = (typeof catalogue.kinds)[number];

export const BLOCK_KINDS: readonly BlockKind[] = catalogue.kinds;

const BY_ID: ReadonlyMap<string, BlockKind> = new Map(BLOCK_KINDS.map((kind) => [kind.id, kind]));
const DIRECTIVES: ReadonlyMap<string, string> = new Map(registry.directives.flatMap(({ name, aliases }) => [name, ...aliases].map((written) => [written, name] as const)));

/** The id of a directive as a post writes it: an older post may still use the one it had before. */
export const directiveId = (written: string): string => DIRECTIVES.get(written) ?? written;

/** A kind by its id, or by an id it had before. */
export const kindById = (id: string): BlockKind | undefined => BY_ID.get(directiveId(id));

/** What a kind is called wherever it is shown; one built for a page of its own has no name but its id. */
export const nameOfKind = (id: string): string => kindById(id)?.label ?? id;

/** A kind in the middle of a sentence: "step-by-step drawing", "Mermaid diagram", "tabs block". */
export function nounOf(id: string): string {
  const name = nameOfKind(id);
  const lower = /^(?:[A-Z]{2}|Mermaid\b)/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);
  return /s$/.test(lower) ? `${lower} block` : lower;
}

/** "a chart", "an SVG drawing". */
export const aNoun = (id: string): string => `${/^(?:[aeiou]|SVG)/i.test(nounOf(id)) ? "an" : "a"} ${nounOf(id)}`;

const OPENS = /^:{3,}\s*([a-z][\w-]*)/;

/** What a `:::` block is, by its directive and what is in it: Mermaid draws several kinds. */
export function directiveKind(directive: string, body: string): string {
  const id = directiveId(directive);
  if (id !== "mermaid") return id;
  if (/^\s*sequenceDiagram\b/m.test(body)) return "sequence";
  return /^\s*stateDiagram\b/m.test(body) || /^\s*stateDiagram-v2\b/m.test(body) ? "states" : id;
}

const TASK = /^\s*[-*+]\s+\[[ xX]\]\s/;

/** What one block of Markdown is, or `null` for running text, a heading or a picture. */
export function kindOf(source: string): string | null {
  const text = source.trim();
  const directive = OPENS.exec(text);
  if (directive) return directiveKind(directive[1], text);
  if (/^(?:`{3,}|~{3,})/.test(text)) return "code";
  if (TASK.test(text)) return "tasks";
  if (/^\s*[-*+]\s+\S/.test(text)) return "bullets";
  if (/^\s*\d+[.)]\s+\S/.test(text)) return "numbers";
  if (text.startsWith(">")) return "blockquote";
  return /^\|.*\|\s*\n\|[\s:|-]+\|/.test(text) ? "table" : null;
}
