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
    | { kind: "codebase" };
};

/** The board's Insert menu: every genuine.dev template, grouped. */
export const INSERT_ITEMS: InsertItem[] = [
  // Text
  {
    id: "callout", label: "Callout", hint: "warning, info, tip, success, danger, note", keywords: "warn note tip alert",
    icon: "!", tone: "var(--warn)", group: "Text",
    insert: { kind: "markdown", source: ':::callout warn "Heads up"\nSomething worth flagging.\n:::' },
  },
  {
    id: "aside", label: "Character aside", hint: "avatar, name, a line in your voice", keywords: "voice character",
    icon: "gb", tone: "var(--vio)", group: "Text",
    insert: { kind: "markdown", source: ':::aside 🦀 "Ferris"\nA personal note, in a character\'s voice.\n:::' },
  },
  {
    id: "quote", label: "Pull quote", hint: "a quote with its source", keywords: "citation",
    icon: '"', group: "Text",
    insert: { kind: "markdown", source: ':::quote "Ada Lovelace — Notes, 1843"\nThe Analytical Engine weaves algebraic patterns.\n:::' },
  },
  {
    id: "details", label: "Details / spoiler", hint: "collapsed until the reader opens it", keywords: "toggle spoiler collapse",
    icon: "▸", group: "Text",
    insert: { kind: "markdown", source: ':::details "Show the solution"\nThe hidden content goes here.\n:::' },
  },
  {
    id: "section", label: "Section label", hint: "a small label over a section", keywords: "eyebrow",
    icon: "§", group: "Text",
    insert: { kind: "markdown", source: ":::section system architecture\n:::" },
  },
  // Diagrams
  {
    id: "diagram", label: "Diagram (inline SVG)", hint: "an SVG drawn in the post's colours", keywords: "svg figure",
    icon: "◇", tone: "var(--fnc)", group: "Diagrams",
    insert: {
      kind: "markdown",
      source:
        ':::diagram\n<svg viewBox="0 0 320 120" xmlns="http://www.w3.org/2000/svg">\n  <rect x="20" y="40" width="120" height="40" rx="6" fill="var(--acc-bg)" stroke="var(--acc)"/>\n  <text x="80" y="65" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">source</text>\n  <line x1="140" y1="60" x2="178" y2="60" stroke="var(--dim)" stroke-width="1.5"/>\n  <rect x="180" y="40" width="120" height="40" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)"/>\n  <text x="240" y="65" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="12">output</text>\n</svg>\n:::',
    },
  },
  {
    id: "diagram-sequence", label: "Diagram sequence", hint: "steps the reader plays through", keywords: "animation steps player",
    icon: "▶", tone: "var(--vio)", group: "Diagrams",
    insert: {
      kind: "markdown",
      source:
        ':::diagram-sequence\n:::step "Step 1"\n<svg viewBox="0 0 320 120" xmlns="http://www.w3.org/2000/svg">\n  <rect x="20" y="40" width="120" height="40" rx="6" fill="var(--acc-bg)" stroke="var(--acc)"/>\n</svg>\n:::\n:::step "Step 2"\n<svg viewBox="0 0 320 120" xmlns="http://www.w3.org/2000/svg">\n  <rect x="20" y="40" width="120" height="40" rx="6" fill="var(--acc-bg)" stroke="var(--acc)"/>\n  <rect x="180" y="40" width="120" height="40" rx="6" fill="var(--fnc-bg)" stroke="var(--fnc)"/>\n</svg>\n:::\n:::',
    },
  },
  {
    id: "mermaid", label: "Mermaid diagram", hint: "graphs and flows from text", keywords: "graph flowchart",
    icon: "⟶", tone: "var(--grn)", group: "Diagrams",
    insert: { kind: "markdown", source: ":::mermaid\ngraph TD\n  A[Client] --> B[Gateway]\n  B --> C[Service]\n:::" },
  },
  // Structure
  {
    id: "timeline", label: "Timeline", hint: "dated entries", keywords: "calendar dates history years",
    icon: "◷", tone: "var(--acc)", group: "Structure",
    insert: { kind: "markdown", source: ":::timeline\n2026 Milestone — what happened.\n2025 Earlier — the year before.\n:::" },
  },
  {
    id: "tabs", label: "Concept tabs", hint: "one concept per tab", keywords: "tabs",
    icon: "⊟", group: "Structure",
    insert: { kind: "markdown", source: ':::tabs\n:::tab "Tab label"\n:::concept micro "Concept name"\nThe explanation.\n:::\n:::\n:::' },
  },
  {
    id: "accordion", label: "Build accordion", hint: "phases with their decisions", keywords: "phases decisions",
    icon: "≡", group: "Structure",
    insert: { kind: "markdown", source: ':::accordion 1 "Phase title" "subtitle"\n:::decision "Decision"\nThe reasoning.\n:::\n:::' },
  },
  {
    id: "signals", label: "Design signals", hint: "decisions and why", keywords: "decisions",
    icon: "◈", group: "Structure",
    insert: { kind: "markdown", source: ':::signals\n:::signal "Decision"\nWhy it was made.\n:::\n:::' },
  },
  {
    id: "meta-pills", label: "Meta pills", hint: "label and value pills", keywords: "facts",
    icon: "◦", group: "Structure",
    insert: { kind: "markdown", source: ":::meta-pills\nLanguage | Rust\nStatus | shipping\n:::" },
  },
  // Data
  {
    id: "matrix", label: "Communication matrix", hint: "who talks to whom", keywords: "table protocol",
    icon: "▦", group: "Data",
    insert: { kind: "markdown", source: ":::matrix\n| From → To | Protocol | Notes |\n|---|---|---|\n| a → b | gRPC | note |\n:::" },
  },
  {
    id: "grid", label: "Coverage grid", hint: "components and what they do", keywords: "grid",
    icon: "▣", group: "Data",
    insert: { kind: "markdown", source: ':::grid\n:::gitem "Component"\nWhat it does.\n:::\n:::' },
  },
  {
    id: "stack", label: "Tech stack grid", hint: "tools and their jobs", keywords: "stack tools",
    icon: "⚙", group: "Data",
    insert: { kind: "markdown", source: ":::stack\naxum | HTTP API\ntokio | async runtime\nsqlx | Postgres\n:::" },
  },
  {
    id: "cards", label: "Service cards", hint: "one card per service", keywords: "services",
    icon: "▤", group: "Data",
    insert: {
      kind: "markdown",
      source: ':::cards\n:::card gateway "service-name" "owns: responsibility"\n- pattern\nA sentence describing the service.\n:::\n:::',
    },
  },
  // Media
  { id: "image", label: "Image", hint: "upload or pick from the library", keywords: "picture photo upload", icon: "▨", group: "Media", insert: { kind: "image" } },
  {
    id: "equation", label: "Equation", hint: "display maths", keywords: "math latex katex",
    icon: "∑", group: "Media",
    insert: { kind: "markdown", source: ":::math\ne^{i\\pi} + 1 = 0\n:::" },
  },
  {
    id: "code", label: "Code block", hint: "highlighted, with a file name", keywords: "snippet fence",
    icon: "</>", group: "Media",
    insert: { kind: "markdown", source: '```rust filename="src/main.rs"\nfn main() {}\n```' },
  },
  {
    id: "codebase", label: "Code project", hint: "several files with a walkthrough", keywords: "codebase files folder repo project multi file walkthrough",
    icon: "{ }", tone: "var(--vio)", group: "Media",
    insert: { kind: "codebase" },
  },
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
