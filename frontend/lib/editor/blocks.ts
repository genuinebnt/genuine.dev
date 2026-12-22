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

/** The names and codes of directives the renderer knows; anything else shows its own name. */
const DIRECTIVES: Record<string, { code: string; name: string }> = {
  quote: { code: "QT", name: "Pull quote" },
  details: { code: "TG", name: "Details" },
  section: { code: "§", name: "Section label" },
  diagram: { code: "DG", name: "Diagram" },
  "diagram-sequence": { code: "SEQ", name: "Diagram sequence" },
  mermaid: { code: "MMD", name: "Mermaid diagram" },
  timeline: { code: "TL", name: "Timeline" },
  tabs: { code: "TAB", name: "Concept tabs" },
  accordion: { code: "ACC", name: "Build accordion" },
  signals: { code: "SIG", name: "Design signals" },
  "meta-pills": { code: "MP", name: "Meta pills" },
  matrix: { code: "MX", name: "Communication matrix" },
  grid: { code: "GR", name: "Coverage grid" },
  stack: { code: "STK", name: "Tech stack" },
  cards: { code: "CRD", name: "Service cards" },
  math: { code: "∑", name: "Equation" },
  codebase: { code: "CP", name: "Code project" },
};

const clip = (text: string, length = 48): string =>
  text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;

/** The image a paragraph holds, when that's all it holds: the editor treats it as a block. */
export function soleImage(node: Node): Node | null {
  if (node.type.name !== "paragraph" || node.childCount !== 1) return null;
  const child = node.firstChild;
  return child?.type.name === "image" ? child : null;
}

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
      return { code: "P", name: "Paragraph", label: text, detail: "" };
    }
    case "blockquote":
      return { code: '"', name: "Quote", label: text, detail: "" };
    case "bulletList":
    case "orderedList":
    case "taskList":
      return {
        code: node.type.name === "taskList" ? "☐" : node.type.name === "orderedList" ? "1." : "•",
        name: node.type.name === "taskList" ? "Task list" : "List",
        label: text,
        detail: `${node.childCount} items`,
      };
    case "codeBlock": {
      const language = String(attrs.language ?? "");
      return { code: "</>", name: "Code", label: String(attrs.filename ?? "") || language || "code", detail: language };
    }
    case "table": {
      const firstRow = node.firstChild;
      return {
        code: "TBL",
        name: "Table",
        label: clip(firstRow?.firstChild?.textContent.trim() || "table"),
        detail: `${firstRow?.childCount ?? 0}×${node.childCount}`,
      };
    }
    case "horizontalRule":
      return { code: "—", name: "Divider", label: "", detail: "" };
    case "callout":
      return { code: "CO", name: "Callout", label: clip(String(attrs.title ?? "")) || text, detail: String(attrs.variant ?? "") };
    case "aside":
      return {
        code: "AS",
        name: "Aside",
        label: [attrs.avatar, attrs.title].filter(Boolean).join(" · ") || text,
        detail: "",
      };
    case "directive": {
      const name = String(attrs.name ?? "");
      const known = DIRECTIVES[name];
      return { code: known?.code ?? name.slice(0, 3).toUpperCase(), name: known?.name ?? name, label: known?.name ?? name, detail: "" };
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

/** The registry's example for a directive: the text the Insert and slash menus write, so no menu keeps a copy of its own. */
export function directiveExample(name: string): string {
  const entry = registry.directives.find((directive) => directive.name === name);
  if (!entry) throw new Error(`directive "${name}" is not in the registry`);
  return entry.example;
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
    /** Opens the list of exported assistant runs; the block names the one picked by its hash. */
    | { kind: "trace" };
};

/** The board's Insert menu: every genuine.dev template, grouped. */
const MENU_ITEMS: InsertItem[] = [
  // Text
  {
    id: "callout", label: "Callout", hint: "warning, info, tip, success, danger, note", keywords: "warn note tip alert",
    icon: "!", tone: "var(--warn)", group: "Text",
    insert: { kind: "markdown", source: directiveExample("callout") },
  },
  {
    id: "aside", label: "Character aside", hint: "avatar, name, a line in your voice", keywords: "voice character",
    icon: "gb", tone: "var(--vio)", group: "Text",
    insert: { kind: "markdown", source: directiveExample("aside") },
  },
  {
    id: "quote", label: "Pull quote", hint: "a quote with its source", keywords: "citation",
    icon: '"', group: "Text",
    insert: { kind: "markdown", source: directiveExample("quote") },
  },
  {
    id: "details", label: "Details / spoiler", hint: "collapsed until the reader opens it", keywords: "toggle spoiler collapse",
    icon: "▸", group: "Text",
    insert: { kind: "markdown", source: directiveExample("details") },
  },
  {
    id: "section", label: "Section label", hint: "a small label over a section", keywords: "eyebrow",
    icon: "§", group: "Text",
    insert: { kind: "markdown", source: directiveExample("section") },
  },
  // Diagrams
  {
    id: "diagram", label: "Diagram (inline SVG)", hint: "an SVG drawn in the post's colours", keywords: "svg figure",
    icon: "◇", tone: "var(--fnc)", group: "Diagrams",
    insert: {
      kind: "markdown",
      source: directiveExample("diagram"),
    },
  },
  {
    id: "diagram-sequence", label: "Diagram sequence", hint: "steps the reader plays through", keywords: "animation steps player",
    icon: "▶", tone: "var(--vio)", group: "Diagrams",
    insert: {
      kind: "markdown",
      source: directiveExample("diagram-sequence"),
    },
  },
  {
    id: "mermaid", label: "Mermaid diagram", hint: "graphs and flows from text", keywords: "graph flowchart",
    icon: "⟶", tone: "var(--grn)", group: "Diagrams",
    insert: { kind: "markdown", source: directiveExample("mermaid") },
  },
  // Structure
  {
    id: "timeline", label: "Timeline", hint: "dated entries", keywords: "calendar dates history years",
    icon: "◷", tone: "var(--acc)", group: "Structure",
    insert: { kind: "markdown", source: directiveExample("timeline") },
  },
  {
    id: "tabs", label: "Concept tabs", hint: "one concept per tab", keywords: "tabs",
    icon: "⊟", group: "Structure",
    insert: { kind: "markdown", source: directiveExample("tabs") },
  },
  {
    id: "accordion", label: "Build accordion", hint: "phases with their decisions", keywords: "phases decisions",
    icon: "≡", group: "Structure",
    insert: { kind: "markdown", source: directiveExample("accordion") },
  },
  {
    id: "signals", label: "Design signals", hint: "decisions and why", keywords: "decisions",
    icon: "◈", group: "Structure",
    insert: { kind: "markdown", source: directiveExample("signals") },
  },
  {
    id: "meta-pills", label: "Meta pills", hint: "label and value pills", keywords: "facts",
    icon: "◦", group: "Structure",
    insert: { kind: "markdown", source: directiveExample("meta-pills") },
  },
  // Data
  {
    id: "matrix", label: "Communication matrix", hint: "who talks to whom", keywords: "table protocol",
    icon: "▦", group: "Data",
    insert: { kind: "markdown", source: directiveExample("matrix") },
  },
  {
    id: "grid", label: "Coverage grid", hint: "components and what they do", keywords: "grid",
    icon: "▣", group: "Data",
    insert: { kind: "markdown", source: directiveExample("grid") },
  },
  {
    id: "stack", label: "Tech stack grid", hint: "tools and their jobs", keywords: "stack tools",
    icon: "⚙", group: "Data",
    insert: { kind: "markdown", source: directiveExample("stack") },
  },
  {
    id: "cards", label: "Service cards", hint: "one card per service", keywords: "services",
    icon: "▤", group: "Data",
    insert: {
      kind: "markdown",
      source: directiveExample("cards"),
    },
  },
  // Media
  { id: "image", label: "Image", hint: "upload or pick from the library", keywords: "picture photo upload", icon: "▨", group: "Media", insert: { kind: "image" } },
  {
    id: "equation", label: "Equation", hint: "display maths", keywords: "math latex katex",
    icon: "∑", group: "Media",
    insert: { kind: "markdown", source: directiveExample("math") },
  },
  {
    id: "code", label: "Code block", hint: "highlighted, with a file name", keywords: "snippet fence",
    icon: "</>", group: "Media",
    insert: { kind: "markdown", source: '```rust filename="src/main.rs"\nfn main() {}\n```' },
  },
  {
    id: "trace", label: "Recorded run", hint: "an assistant run readers can step through", keywords: "trace assistant run replay export steps ai",
    icon: "▶", tone: "var(--vio)", group: "Media",
    insert: { kind: "trace" },
  },
  {
    id: "codebase", label: "Code project", hint: "several files with a walkthrough", keywords: "codebase files folder repo project multi file walkthrough",
    icon: "{ }", tone: "var(--vio)", group: "Media",
    insert: { kind: "codebase" },
  },
];

/** The menu's name for a registry directive that has no hand-drawn entry above: "icon-cards" reads "Icon cards". */
function titleOf(name: string): string {
  const words = name.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Every item the Insert and slash menus offer. The entries above give the directives we drew an icon and a group; a content
 * directive added to the registry with no entry there still appears, from its own summary and example, so the menu can never
 * miss a block the site has.
 */
export const INSERT_ITEMS: InsertItem[] = [
  ...MENU_ITEMS,
  ...registry.directives
    .filter((entry) => entry.content && !MENU_ITEMS.some((item) => item.id === entry.name || (item.insert.kind === "markdown" && item.insert.source === entry.example)))
    .map((entry): InsertItem => ({
      id: entry.name,
      label: titleOf(entry.name),
      hint: entry.summary,
      keywords: entry.whenToUse,
      icon: "▤",
      group: "Structure",
      insert: { kind: "markdown", source: entry.example },
    })),
];

/** Plain Markdown blocks the slash menu also offers. */
export const BASIC_BLOCKS: InsertItem[] = [
  { id: "h1", label: "Heading 1", hint: "a page title", keywords: "title", icon: "H1", group: "Blocks", insert: { kind: "markdown", source: "# Heading" } },
  { id: "h2", label: "Heading 2", hint: "a section", keywords: "section", icon: "H2", group: "Blocks", insert: { kind: "markdown", source: "## Heading" } },
  { id: "h3", label: "Heading 3", hint: "a subsection", keywords: "subsection", icon: "H3", group: "Blocks", insert: { kind: "markdown", source: "### Heading" } },
  { id: "bullets", label: "Bulleted list", hint: "unordered items", keywords: "list ul", icon: "•", group: "Blocks", insert: { kind: "markdown", source: "- Item" } },
  { id: "numbers", label: "Numbered list", hint: "ordered items", keywords: "list ol", icon: "1.", group: "Blocks", insert: { kind: "markdown", source: "1. Item" } },
  { id: "tasks", label: "Task list", hint: "items to tick off", keywords: "todo checkbox", icon: "☐", group: "Blocks", insert: { kind: "markdown", source: "- [ ] Item" } },
  { id: "blockquote", label: "Quote", hint: "an indented quotation", keywords: "blockquote", icon: "❝", group: "Blocks", insert: { kind: "markdown", source: "> Quote" } },
  { id: "table", label: "Table", hint: "rows and columns", keywords: "grid", icon: "▦", group: "Blocks", insert: { kind: "markdown", source: "| Column | Column |\n| --- | --- |\n| Cell | Cell |" } },
  { id: "divider", label: "Divider", hint: "a horizontal rule", keywords: "rule hr", icon: "—", group: "Blocks", insert: { kind: "markdown", source: "---" } },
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

/**
 * Matches the slash menu's query. A label that starts with the query ranks first, then a
 * word in the label that does, then any match in the label, then a keyword match.
 */
export function matchSlash(query: string, items: InsertItem[] = SLASH_ITEMS): SlashResult {
  const q = query.trim().toLowerCase();
  if (!q) return { group: null, best: items.map((item) => ({ item, mark: null })), also: [] };

  const scored: { match: SlashMatch; score: number; order: number }[] = [];
  items.forEach((item, order) => {
    const label = item.label.toLowerCase();
    const at = label.indexOf(q);
    let score = 0;
    if (at === 0) score = 4;
    else if (at > 0 && /[\s(/-]/.test(label[at - 1])) score = 3;
    else if (at > 0) score = 2;
    else if (item.keywords.split(" ").some((word) => word.startsWith(q))) score = 1;
    if (score > 0) scored.push({ match: { item, mark: at >= 0 ? [at, at + q.length] : null }, score, order });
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
