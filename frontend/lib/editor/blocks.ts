/**
 * What the editor calls each kind of block, and what it can insert.
 *
 * `describeBlock` names a node the way the outline, the find results, the selected block's
 * label and the status bar show it. `INSERT_ITEMS` is the catalogue behind the Insert menu
 * and the slash menu: every template is Markdown, read into the document by the same WASM
 * codec that loads it, so an inserted block is exactly what typing it in the Markdown view
 * would make.
 */

import type { Node } from "@tiptap/pm/model";
import { directiveKind, nameOfKind } from "./blockKinds";
import registry from "./directives.generated.json";

export type BlockDescription = {
  /** The short code the outline and find results lead with, e.g. `H2`, `CO`, `</>`. */
  code: string;
  /** The block's name, e.g. "Callout". */
  name: string;
  /** What identifies this block among others of its kind: a heading's text, a file name. */
  label: string;
  /** A short fact worth showing beside it: a callout's tone, a code block's language. */
  detail: string;
};

/** How the registry offers a directive; a block built for one page is not offered. */
function directiveMenu(name: string) {
  return registry.directives.find((entry) => entry.name === name)?.menu ?? undefined;
}

const clip = (text: string, length = 48): string =>
  text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;

/** The image a paragraph holds, when that's all it holds: the editor treats it as a block. */
export function soleImage(node: Node): Node | null {
  if (node.type.name !== "paragraph" || node.childCount !== 1) return null;
  const child = node.firstChild;
  return child?.type.name === "image" ? child : null;
}

/** A caption as its image keeps it: one line, and nothing at all once it is emptied. */
export const captionOf = (typed: string): string | null => typed.replace(/\s*\n\s*/g, " ") || null;

/** The code and the kind of each list, by its node. */
const LISTS: Record<string, readonly [code: string, kind: string]> = { bulletList: ["•", "bullets"], orderedList: ["1.", "numbers"], taskList: ["☐", "tasks"] };

export function describeBlock(node: Node): BlockDescription {
  const attrs = node.attrs as Record<string, unknown>;
  const text = clip(node.textContent.trim());
  switch (node.type.name) {
    case "heading":
      return { code: `H${String(attrs.level)}`, name: "Heading", label: text, detail: "" };
    case "paragraph": {
      const image = soleImage(node);
      if (image) {
        const alt = String(image.attrs.alt ?? "").trim();
        const src = String(image.attrs.src ?? "");
        return { code: "IMG", name: "Image", label: clip(alt || src.split("/").pop() || "image"), detail: alt ? "" : "no alt" };
      }
      return { code: "P", name: nameOfKind("prose"), label: text, detail: "" };
    }
    case "blockquote":
      return { code: '"', name: nameOfKind("blockquote"), label: text, detail: "" };
    case "bulletList":
    case "orderedList":
    case "taskList": {
      const [code, kind] = LISTS[node.type.name];
      return {
        code,
        name: nameOfKind(kind),
        label: text,
        detail: `${node.childCount} items`,
      };
    }
    case "codeBlock": {
      const language = String(attrs.language ?? "");
      return { code: "</>", name: nameOfKind("code"), label: String(attrs.filename ?? "") || language || "code", detail: language };
    }
    case "table": {
      const firstRow = node.firstChild;
      return {
        code: "TBL",
        name: nameOfKind("table"),
        label: clip(firstRow?.firstChild?.textContent.trim() || "table"),
        detail: `${firstRow?.childCount ?? 0}×${node.childCount}`,
      };
    }
    case "horizontalRule":
      return { code: "—", name: "Divider", label: "", detail: "" };
    case "callout":
      return { code: "CO", name: nameOfKind("callout"), label: clip(String(attrs.title ?? "")) || text, detail: String(attrs.variant ?? "") };
    case "aside":
      return {
        code: "AS",
        name: nameOfKind("aside"),
        label: [attrs.avatar, attrs.title].filter(Boolean).join(" · ") || text,
        detail: "",
      };
    case "directive": {
      const name = String(attrs.name ?? "");
      const called = nameOfKind(directiveKind(name, String(attrs.source ?? "")));
      return { code: directiveMenu(name)?.code ?? name.slice(0, 3).toUpperCase(), name: called, label: called, detail: "" };
    }
    case "rawBlock":
      return { code: "RAW", name: "Raw block", label: clip(String(attrs.source ?? "").trim()), detail: "" };
    default:
      return { code: "•", name: node.type.name, label: text, detail: "" };
  }
}

/** Highlighted code lines: `3-6,8` → {3, 4, 5, 6, 8}. Unreadable parts are skipped. */
export function parseLineRanges(spec: string): Set<number> {
  const lines = new Set<number>();
  for (const part of spec.split(",")) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
    if (!match) continue;
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    // A runaway range ("1-999999") would otherwise build a huge set for nothing.
    for (let line = start; line <= Math.min(end, start + 2000); line++) lines.add(line);
  }
  return lines;
}

export type InsertGroup = "Text" | "Blocks" | "Diagrams" | "Structure" | "Data" | "Media";

export type InsertItem = {
  id: string;
  label: string;
  /** One line under the label in the slash menu. */
  hint: string;
  /** Extra words the slash menu matches on. */
  keywords: string;
  icon: string;
  /** A CSS colour for the icon, e.g. `var(--warn)`. */
  tone?: string;
  group: InsertGroup;
  insert:
    | { kind: "markdown"; source: string }
    /** Opens the image picker instead of inserting text. */
    | { kind: "image" }
    /** Opens the code project templates; the project is written by the codec, not from a fixed text. */
    | { kind: "codebase" }
    /** Opens the card that redraws a photo. */
    | { kind: "photo" }
    /** Opens the list of exported assistant runs; the block names the one picked by its hash. */
    | { kind: "trace" };
};

/** The `:::` blocks as menu items, from the registry: a directive added there is offered with nothing written here. */
const DIRECTIVE_ITEMS: InsertItem[] = registry.directives.flatMap((entry): InsertItem[] => {
  const { menu } = entry;
  if (!menu) return [];
  return [
    {
      id: entry.name,
      label: menu.label,
      hint: menu.hint,
      keywords: menu.keywords,
      icon: menu.icon,
      tone: menu.tone ?? undefined,
      group: menu.group as InsertGroup,
      insert: menu.picker ? { kind: menu.picker as "trace" | "codebase" } : { kind: "markdown", source: entry.example },
    },
  ];
});

const IMAGE_ITEM: InsertItem = { id: "image", label: "Image", hint: "upload or pick from the library", keywords: "picture photo upload", icon: "▨", group: "Media", insert: { kind: "image" } };

/** Whatever block shows what is on a photo: the block is the renderer's, what is in it is the photo's. */
const PHOTO_ITEM: InsertItem = { id: "photo-drawing", label: "From a photo or a sketch", hint: "becomes a diagram, chart or table", keywords: "drawing whiteboard picture camera paper hand drawn scan convert chart table timeline sequence formula ai", icon: "◱", tone: "var(--grn)", group: "Diagrams", insert: { kind: "photo" } };

/** Tabs in their other layout, which people look for by name. A switch in the block's settings goes between the two. */
const SIDE_BY_SIDE_ITEM: InsertItem = {
  id: "side-by-side", label: "Side by side", hint: "before and after, or two ways", keywords: "compare columns before after versus two diff", icon: "◫", group: "Structure",
  insert: { kind: "markdown", source: ':::tabs side-by-side\n:::tab "Before"\n```rust\nlet page = lock.write();\nlet row = page.find(key);\n```\n:::\n:::tab "After"\n```rust\nlet page = lock.read();\nlet row = page.find(key);\n```\n:::\n:::' },
};

const CODE_ITEM: InsertItem = {
  id: "code", label: nameOfKind("code"), hint: "highlighted, with a file name", keywords: "snippet fence",
  icon: "</>", group: "Media",
  insert: { kind: "markdown", source: '```rust filename="src/main.rs"\nfn main() {}\n```' },
};

/**
 * Every item the Insert and slash menus offer: the registry's directives, plus the blocks that are not directives and tabs in their other layout. The
 * board's Media column reads Image, what is written straight in, Code block, then the blocks that open a picker.
 */
export const INSERT_ITEMS: InsertItem[] = [
  ...DIRECTIVE_ITEMS.filter((item) => item.group !== "Media").flatMap((item) => (item.id === "tabs" ? [item, SIDE_BY_SIDE_ITEM] : [item])),
  PHOTO_ITEM,
  IMAGE_ITEM,
  ...DIRECTIVE_ITEMS.filter((item) => item.group === "Media" && item.insert.kind === "markdown"),
  CODE_ITEM,
  ...DIRECTIVE_ITEMS.filter((item) => item.group === "Media" && item.insert.kind !== "markdown"),
];

/** Plain Markdown blocks the slash menu also offers. */
export const BASIC_BLOCKS: InsertItem[] = [
  { id: "text", label: nameOfKind("prose"), hint: "plain sentences", keywords: "text plain", icon: "¶", group: "Blocks", insert: { kind: "markdown", source: "" } },
  { id: "h1", label: "Heading 1", hint: "a page title", keywords: "title h1 #", icon: "H1", group: "Blocks", insert: { kind: "markdown", source: "# Heading" } },
  { id: "h2", label: "Heading 2", hint: "a section", keywords: "section h2 ##", icon: "H2", group: "Blocks", insert: { kind: "markdown", source: "## Heading" } },
  { id: "h3", label: "Heading 3", hint: "a subsection", keywords: "subsection h3 ###", icon: "H3", group: "Blocks", insert: { kind: "markdown", source: "### Heading" } },
  { id: "bullets", label: nameOfKind("bullets"), hint: "unordered items", keywords: "list ul unordered points", icon: "•", group: "Blocks", insert: { kind: "markdown", source: "- Item" } },
  { id: "numbers", label: nameOfKind("numbers"), hint: "ordered items", keywords: "list ol ordered", icon: "1.", group: "Blocks", insert: { kind: "markdown", source: "1. Item" } },
  { id: "tasks", label: nameOfKind("tasks"), hint: "items to tick off", keywords: "todo to-do checkbox checklist", icon: "☐", group: "Blocks", insert: { kind: "markdown", source: "- [ ] Item" } },
  { id: "blockquote", label: nameOfKind("blockquote"), hint: "an indented quotation", keywords: "blockquote", icon: "❝", group: "Blocks", insert: { kind: "markdown", source: "> Quote" } },
  { id: "table", label: nameOfKind("table"), hint: "rows and columns", keywords: "grid", icon: "▦", group: "Blocks", insert: { kind: "markdown", source: "| Column | Column |\n| --- | --- |\n| Cell | Cell |" } },
  { id: "divider", label: "Divider", hint: "a horizontal rule", keywords: "rule hr line separator", icon: "—", group: "Blocks", insert: { kind: "markdown", source: "---" } },
];

/** Everything the slash menu can insert. */
export const SLASH_ITEMS: InsertItem[] = [...BASIC_BLOCKS, ...INSERT_ITEMS];

/** Groups in the order the Insert menu lays out its columns. */
export const INSERT_COLUMNS: InsertGroup[][] = [["Text"], ["Diagrams"], ["Structure"], ["Data"], ["Media"]];

export type SlashMatch = {
  item: InsertItem;
  /** The matched span of the label, to mark, or null when only a keyword matched. */
  mark: [number, number] | null;
};

export type SlashResult = {
  /** The best match's group, in full: what the author most likely wants, and its neighbours. */
  group: InsertGroup | null;
  best: SlashMatch[];
  /** Other matches from other groups. */
  also: SlashMatch[];
};

/** How well an item answers a query already trimmed and lower-cased: 0 is not at all. */
function matchItem(item: InsertItem, q: string): { match: SlashMatch; score: number } {
  const label = item.label.toLowerCase();
  const at = label.indexOf(q);
  let score = 0;
  if (at === 0) score = 4;
  else if (at > 0 && /[\s(/-]/.test(label[at - 1])) score = 3;
  else if (at > 0) score = 2;
  else if (item.keywords.split(" ").some((word) => word.startsWith(q))) score = 1;
  return { match: { item, mark: at >= 0 ? [at, at + q.length] : null }, score };
}

/** What the Insert menu shows: every item that answers the query, in the order its columns are read. */
export function insertMatches(query: string, items: InsertItem[] = INSERT_ITEMS): SlashMatch[] {
  const q = query.trim().toLowerCase();
  return INSERT_COLUMNS.flat().flatMap((group) =>
    items
      .filter((item) => item.group === group)
      .flatMap((item) => {
        if (!q) return [{ item, mark: null }];
        const { match, score } = matchItem(item, q);
        return score > 0 ? [match] : [];
      }),
  );
}

/**
 * Matches the slash menu's query. A label that starts with the query ranks first, then a
 * word in the label that does, then any match in the label, then a keyword match.
 */
export function matchSlash(query: string, items: InsertItem[] = SLASH_ITEMS): SlashResult {
  const q = query.trim().toLowerCase();
  if (!q) return { group: null, best: items.map((item) => ({ item, mark: null })), also: [] };

  const scored: { match: SlashMatch; score: number; order: number }[] = [];
  items.forEach((item, order) => {
    const found = matchItem(item, q);
    if (found.score > 0) scored.push({ ...found, order });
  });
  if (scored.length === 0) return { group: null, best: [], also: [] };

  scored.sort((a, b) => b.score - a.score || a.order - b.order);
  const group = scored[0].match.item.group;
  const matched = new Map(scored.map(({ match }) => [match.item.id, match]));
  const best = items
    .filter((item) => item.group === group)
    .map((item) => matched.get(item.id) ?? { item, mark: null })
    // The group's matches first, so Enter picks the best one; its other blocks follow.
    .sort((a, b) => Number(b.mark !== null || matched.has(b.item.id)) - Number(a.mark !== null || matched.has(a.item.id)));
  const also = scored.map(({ match }) => match).filter((match) => match.item.group !== group);
  return { group, best, also };
}
