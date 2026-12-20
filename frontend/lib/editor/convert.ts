/**
 * Converting a block from one shape to another (AGENT-PLAN §65.4, C1 and C4).
 *
 * Most conversions of a list-like block never need a model: a bullet list, a `:::stack`, a
 * `:::matrix`, a `:::grid` and the like are the same label-and-text pairs written differently. Those
 * run here, on the block's Markdown, and are exact. Anything that has to choose wording or
 * structure (prose to a callout, a list to cards) is marked `model` in the matrix and goes through
 * the composer instead. `meaningDelta` is the check both routes share: it lists every sentence that
 * a conversion dropped or added, so a card can show it before the author accepts.
 */

/** The shapes the matrix knows. Each is written as Markdown (a list, a table) or as one directive. */
export type Shape = "prose" | "bullets" | "numbers" | "stack" | "meta-pills" | "icon-cards" | "timeline" | "matrix" | "grid" | "signals" | "cards" | "callout" | "details" | "quote";

/** What each shape is called in a menu. */
export const SHAPE_LABEL: Record<Shape, string> = {
  prose: "Paragraph",
  bullets: "Bulleted list",
  numbers: "Numbered list",
  stack: "Stack",
  "meta-pills": "Meta pills",
  "icon-cards": "Icon cards",
  timeline: "Timeline",
  matrix: "Matrix",
  grid: "Grid",
  signals: "Signals",
  cards: "Cards",
  callout: "Callout",
  details: "Details",
  quote: "Quote",
};

/** How a conversion is done: `shape` is exact and needs no model; `model` is proposed by the composer. */
export type ConversionRoute = "shape" | "model";

/** One entry of the matrix: where it can go, and what the author gives up. */
export interface Conversion {
  to: Shape;
  route: ConversionRoute;
  /** What is lost or added, as a phrase for the card. Empty when nothing is. */
  note: string;
}

/** The shapes made of label-and-text pairs, which convert among themselves exactly. */
const PAIR_SHAPES: Shape[] = ["bullets", "numbers", "stack", "meta-pills", "icon-cards", "timeline", "matrix", "grid", "signals"];

function pairNote(from: Shape, to: Shape): string {
  const notes: string[] = [];
  if (from === "icon-cards") notes.push("drops the icons");
  if (from === "timeline") notes.push("drops the current marker and icons");
  if (from === "matrix") notes.push("drops the heading row");
  if (to === "matrix") notes.push("adds a heading row");
  if (to === "icon-cards" && from !== "icon-cards") notes.push("gives every card the same icon");
  if (to === "timeline") notes.push("each item must start with a year");
  if (["stack", "meta-pills", "icon-cards", "timeline", "grid", "signals"].includes(to) && from !== to) notes.push("each item needs a label and a text");
  return notes.join("; ");
}

function modelConversion(to: Shape, note: string): Conversion {
  return { to, route: "model", note };
}

function pairConversions(from: Shape): Conversion[] {
  return [
    ...PAIR_SHAPES.filter((to) => to !== from).map((to): Conversion => ({ to, route: "shape", note: pairNote(from, to) })),
    ...(from === "bullets" || from === "numbers" ? [modelConversion("cards", "needs a colour and a responsibility for each")] : []),
  ];
}

/** The conversion matrix (C1): for each shape, every shape it can become and how. */
export const CONVERSION_MATRIX: Record<Shape, Conversion[]> = {
  prose: [modelConversion("callout", "needs a tone and a title"), modelConversion("details", "needs a summary line"), modelConversion("quote", "needs an attribution"), modelConversion("bullets", "splits the paragraph into points")],
  bullets: pairConversions("bullets"),
  numbers: pairConversions("numbers"),
  stack: pairConversions("stack"),
  "meta-pills": pairConversions("meta-pills"),
  "icon-cards": pairConversions("icon-cards"),
  timeline: pairConversions("timeline"),
  matrix: pairConversions("matrix"),
  grid: pairConversions("grid"),
  signals: pairConversions("signals"),
  cards: [modelConversion("bullets", "drops the colour and tags"), modelConversion("matrix", "drops the colour and tags")],
  callout: [modelConversion("details", "needs a summary line"), modelConversion("prose", "drops the tone")],
  details: [modelConversion("callout", "needs a tone"), modelConversion("prose", "drops the summary line")],
  quote: [modelConversion("prose", "drops the attribution")],
};

/** One label-and-text pair of a block, whatever shape it came in. */
interface Row {
  label: string;
  text: string;
  /** An icon, which only icon-cards keep. */
  icon?: string;
}

interface Entries {
  shape: Shape;
  rows: Row[];
}

const SEPARATORS = [" — ", " – ", ": ", " - "];

/** "Mutex: guards one value" → label "Mutex", text "guards one value"; no separator leaves the text empty. */
function splitLabel(item: string): Row {
  for (const separator of SEPARATORS) {
    const at = item.indexOf(separator);
    if (at > 0 && at < item.length - separator.length) return { label: item.slice(0, at).trim(), text: item.slice(at + separator.length).trim() };
  }
  return { label: item.trim(), text: "" };
}

const BULLET = /^\s*[-*+]\s+(.*\S)\s*$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*\S)\s*$/;
const DIRECTIVE_OPEN = /^:::([a-z-]+)(?:\s+(.*\S))?\s*$/;

const splitPipes = (line: string) => line.split("|").map((cell) => cell.trim());

/** The `:::child arg` blocks inside a directive body, each with its argument and body text; `null` when anything else is in there. */
function childBlocks(body: string[], child: string): { arg: string; text: string }[] | null {
  const found: { arg: string; text: string }[] = [];
  let i = 0;
  while (i < body.length) {
    if (!body[i].trim()) {
      i += 1;
      continue;
    }
    const open = DIRECTIVE_OPEN.exec(body[i].trim());
    if (!open || open[1] !== child) return null;
    let end = i + 1;
    while (end < body.length && body[end].trim() !== ":::") end += 1;
    if (end >= body.length) return null;
    found.push({ arg: open[2] ?? "", text: body.slice(i + 1, end).join(" ").trim() });
    i = end + 1;
  }
  return found.length ? found : null;
}

function readTable(lines: string[]): Row[] | null {
  const isRow = (line: string) => /^\|.*\|$/.test(line.trim());
  if (lines.length < 3 || !lines.every(isRow) || !/^\|[\s:|-]+\|$/.test(lines[1].trim())) return null;
  return lines.slice(2).map((line) => {
    const [label, ...rest] = splitPipes(line.trim().slice(1, -1));
    return { label, text: rest.join(" · ") };
  });
}

/** One timeline line: `2026 | Title | Description | icon | current` or `2026 Title — description`. */
function readTimelineLine(line: string): Row | null {
  const cells = splitPipes(line);
  if (cells.length >= 3) return { label: `${cells[0]} ${cells[1]}`.trim(), text: cells[2] };
  const dated = /^(\S+)\s+(.*?)(?: — (.*))?$/.exec(line.trim());
  return dated ? { label: `${dated[1]} ${dated[2]}`, text: dated[3] ?? "" } : null;
}

/** Reads a block of Markdown into label-and-text pairs, or `null` when it is not a shape this module understands. */
function readEntries(source: string): Entries | null {
  const lines = source.trim().split("\n");
  if (lines.every((line) => BULLET.test(line))) return { shape: "bullets", rows: lines.map((line) => splitLabel(BULLET.exec(line)![1])) };
  if (lines.every((line) => NUMBERED.test(line))) return { shape: "numbers", rows: lines.map((line) => splitLabel(NUMBERED.exec(line)![1])) };

  const open = DIRECTIVE_OPEN.exec(lines[0]);
  if (!open || lines.length < 3 || lines.at(-1)?.trim() !== ":::") return null;
  const name = open[1];
  const body = lines.slice(1, -1);
  const present = body.filter((line) => line.trim());
  const pairs = (width: number) => {
    const rows = present.map(splitPipes);
    return rows.every((cells) => cells.length === width) ? rows : null;
  };
  switch (name) {
    case "stack":
    case "meta-pills": {
      const rows = pairs(2);
      return rows && { shape: name, rows: rows.map(([label, text]) => ({ label, text })) };
    }
    case "icon-cards": {
      const rows = pairs(3);
      return rows && { shape: name, rows: rows.map(([icon, label, text]) => ({ label, text, icon })) };
    }
    case "timeline": {
      const rows = present.map(readTimelineLine);
      return rows.every((row): row is Row => row !== null) ? { shape: name, rows } : null;
    }
    case "matrix": {
      const rows = readTable(present);
      return rows && { shape: name, rows };
    }
    case "grid":
    case "signals": {
      const blocks = childBlocks(body, name === "grid" ? "gitem" : "signal");
      return blocks && { shape: name, rows: blocks.map((block) => ({ label: block.arg, text: block.text })) };
    }
    default:
      return null;
  }
}

const YEAR = /^\d{4}\b/;
const DEFAULT_ICON = "star";

const listItem = (row: Row) => (row.text ? `${row.label}: ${row.text}` : row.label);
const escapeCell = (cell: string) => cell.replace(/\|/g, "\\|");

/** Writes entries as `to`, or `null` when a row lacks something that shape needs or a `|` would break it. */
function writeEntries({ rows, shape }: Entries, to: Shape): string | null {
  const complete = rows.every((row) => row.label && row.text);
  const pipeSafe = rows.every((row) => !row.label.includes("|") && !row.text.includes("|"));
  switch (to) {
    case "bullets":
      return rows.map((row) => `- ${listItem(row)}`).join("\n");
    case "numbers":
      return rows.map((row, index) => `${index + 1}. ${listItem(row)}`).join("\n");
    case "stack":
    case "meta-pills":
      return complete && pipeSafe ? `:::${to}\n${rows.map((row) => `${row.label} | ${row.text}`).join("\n")}\n:::` : null;
    case "icon-cards":
      return complete && pipeSafe ? `:::icon-cards\n${rows.map((row) => `${shape === "icon-cards" ? row.icon : DEFAULT_ICON} | ${row.label} | ${row.text}`).join("\n")}\n:::` : null;
    case "timeline": {
      if (!complete || !pipeSafe || !rows.every((row) => YEAR.test(row.label))) return null;
      return `:::timeline\n${rows.map((row) => `${YEAR.exec(row.label)![0]} | ${row.label.replace(YEAR, "").trim()} | ${row.text}`).join("\n")}\n:::`;
    }
    case "matrix":
      return `:::matrix\n| Item | Notes |\n|---|---|\n${rows.map((row) => `| ${escapeCell(row.label)} | ${escapeCell(row.text)} |`).join("\n")}\n:::`;
    case "grid":
      return complete ? `:::grid\n${rows.map((row) => `:::gitem ${row.label}\n${row.text}\n:::`).join("\n")}\n:::` : null;
    case "signals":
      return complete ? `:::signals\n${rows.map((row) => `:::signal ${row.label}\n${row.text}\n:::`).join("\n")}\n:::` : null;
    default:
      return null;
  }
}

/** The shape a block of Markdown is in, when this module can read it. */
export function shapeOf(source: string): Shape | null {
  return readEntries(source)?.shape ?? null;
}

/** The shapes this block can become without a model. */
export function shapeOnlyTargets(source: string): Shape[] {
  const entries = readEntries(source);
  if (!entries) return [];
  return CONVERSION_MATRIX[entries.shape].filter((conversion) => conversion.route === "shape" && writeEntries(entries, conversion.to) !== null).map((conversion) => conversion.to);
}

/** `source` written as `to`, or `null` when that needs a model or this block does not fit the shape. */
export function convertShapeOnly(source: string, to: Shape): string | null {
  const entries = readEntries(source);
  return entries && shapeOnlyTargets(source).includes(to) ? writeEntries(entries, to) : null;
}

/** What a conversion changed in meaning: statements that went missing or appeared. */
export interface MeaningDelta {
  dropped: string[];
  added: string[];
}

/** Directive arguments that are text rather than settings (`:::gitem Name`, `:::section label`). */
const TEXT_ARGUMENT = new Set(["gitem", "signal", "decision", "section", "eyebrow"]);

/** Splits Markdown into the statements a reader would read separately, with the markup gone. */
function statements(markdown: string): { raw: string; key: string }[] {
  const found: string[] = [];
  for (const line of markdown.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || /^\|?[\s:|-]+\|?$/.test(trimmed) || trimmed === ":::") continue;
    const open = DIRECTIVE_OPEN.exec(trimmed);
    if (open) {
      for (const quoted of (open[2] ?? "").matchAll(/"([^"]+)"/g)) found.push(quoted[1]);
      if (TEXT_ARGUMENT.has(open[1]) && open[2]) found.push(open[2]);
      continue;
    }
    const content = trimmed.replace(/^([-*+]|\d+[.)])\s+/, "").replace(/^[#>]+\s*/, "");
    found.push(...content.split(/\s*\|\s*|\s[—–]\s|:\s|(?<=[.!?])\s+/));
  }
  return found
    .map((raw) => ({ raw: raw.trim(), key: raw.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean).join(" ") }))
    .filter((statement) => statement.key);
}

/** Compares the text of two versions of a block (C4), ignoring markup, separators and order. */
export function meaningDelta(before: string, after: string): MeaningDelta {
  const unmatched = new Map<string, { raw: string; count: number }>();
  for (const { raw, key } of statements(before)) {
    const entry = unmatched.get(key);
    if (entry) entry.count += 1;
    else unmatched.set(key, { raw, count: 1 });
  }
  const added: string[] = [];
  for (const { raw, key } of statements(after)) {
    const entry = unmatched.get(key);
    if (entry && entry.count > 0) entry.count -= 1;
    else added.push(raw);
  }
  const dropped = [...unmatched.values()].flatMap((entry) => Array<string>(entry.count).fill(entry.raw));
  return { dropped, added };
}

/** The instruction the composer gets for a conversion that needs wording: every word stays, only the shape changes. */
export function conversionInstruction(from: Shape, to: Shape): string {
  const target = to === "bullets" || to === "numbers" ? `a ${to === "bullets" ? "bulleted" : "numbered"} list` : `the :::${to} directive`;
  return `Turn this ${SHAPE_LABEL[from].toLowerCase()} into ${target}. Keep every fact and every sentence of the text; add nothing it does not say, and choose any colour, icon or label only from what the text says.`;
}
