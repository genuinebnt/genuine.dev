/**
 * Converting a block from one shape to another (AGENT-PLAN §65.4, C1 and C4).
 *
 * What converts to what, and what each conversion gives up, is the render crate's directive catalogue
 * (`catalogue/conversions.rs`, exported to `catalogue.generated.json` and kept current by a test there), so
 * the editor keeps no second copy. This module is the other half: it reads a block's Markdown into
 * label-and-text pairs and writes it back as another shape. Conversions the catalogue marks `shape` are
 * exact and run here with no model; the ones it marks `model` must choose wording or structure and go
 * through the item's small chat. `meaningDelta` is the check both routes share: it lists every sentence a conversion
 * dropped or added, so a card can show it before the author accepts.
 */

import { BLOCK_KINDS, kindById, kindOf, nameOfKind, nounOf, type BlockKind } from "./blockKinds";
import catalogue from "./catalogue.generated.json";
import { closingLine } from "./cardWords";

/** A kind of block by its id (`bullets`, `stack`, `callout`, ...). */
export type Shape = string;

/** What each kind is called in a menu. */
export const SHAPE_LABEL: Record<Shape, string> = Object.fromEntries(BLOCK_KINDS.map(({ id, label }) => [id, label]));

/** How a conversion is done: `shape` is exact and needs no model; `model` is written by the assistant. */
export type ConversionRoute = "shape" | "model";

/** One entry of the matrix: where it can go, and what the author gives up. */
export interface Conversion {
  to: Shape;
  route: ConversionRoute;
  /** What is lost or added, as a phrase for the card; what the block is for, when there is nothing to say of the two together. */
  note: string;
  /** Whether people often want it: an exact one, or one the catalogue has something to say about. */
  usual: boolean;
  /** Where the insert menu lists the kind it becomes. */
  group: string;
}

const NOTED = new Map(catalogue.conversions.map(({ from, to, route, note }) => [`${from} ${to}`, { route: route as ConversionRoute, note }]));

/** A Mermaid diagram of one kind is a Mermaid diagram already. */
const isAlready = (from: BlockKind, to: BlockKind) => from.id === to.id || (to.id === to.directive && from.directive === to.id);

/** The conversion matrix (C1): for each kind, every other kind it can become, the usual ones first. */
export const CONVERSION_MATRIX: Record<Shape, Conversion[]> = Object.fromEntries(
  BLOCK_KINDS.map((from) => [
    from.id,
    BLOCK_KINDS.filter((to) => to.target && !isAlready(from, to))
      .map((to): Conversion => {
        const noted = NOTED.get(`${from.id} ${to.id}`);
        return { to: to.id, route: noted?.route ?? "model", note: noted?.note ?? to.hint, usual: noted !== undefined, group: to.group };
      })
      .sort((a, b) => Number(b.usual) - Number(a.usual)),
  ]),
);

/** One label-and-text pair of a block, whatever kind it came in. */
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

/** A step of a numbered list or of `:::steps`, whose body can be code, a picture or several paragraphs. */
interface Step {
  title: string;
  body: string[];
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
    case "steps": {
      const steps = readStepBlock(lines);
      // A step with more than one line of words cannot be a row of anything else.
      return steps?.every(({ body: words }) => words.length < 2) ? { shape: name, rows: steps.map(({ title, body: words }) => ({ label: title, text: words[0] ?? "" })) } : null;
    }
    default:
      return null;
  }
}

/** `lines` without the blank ones at either end. */
function trimBlank(lines: string[]): string[] {
  const first = lines.findIndex((line) => line.trim());
  return first === -1 ? [] : lines.slice(first, lines.findLastIndex((line) => line.trim()) + 1);
}

/** A numbered list with more under an item than its own line, or `null`. What an item holds is indented as far as its words. */
function readNumberedSteps(lines: string[]): Step[] | null {
  const steps: Step[] = [];
  let indent = 0;
  for (const line of lines) {
    const open = /^(\d+[.)]\s+)(.*\S)\s*$/.exec(line);
    if (open) {
      indent = open[1].length;
      const { label, text } = splitLabel(open[2]);
      steps.push({ title: label.replace(/^(\*\*|__)(.*)\1$/, "$2"), body: text ? [text] : [] });
    } else if (steps.length === 0 || (line.trim() && line.search(/\S/) < indent)) return null;
    else steps.at(-1)!.body.push(line.slice(indent));
  }
  return steps.length > 0 ? steps.map(({ title, body }) => ({ title, body: trimBlank(body) })) : null;
}

/** The steps of a `:::steps` block, each with its body as written, or `null` when anything else is in there. */
function readStepBlock(lines: string[]): Step[] | null {
  if (lines[0].trim() !== ":::steps" || lines.at(-1)?.trim() !== ":::") return null;
  const body = lines.slice(1, -1);
  const steps: Step[] = [];
  for (let at = 0; at < body.length; at += 1) {
    if (!body[at].trim()) continue;
    const open = /^:::step\s+(?:"([^"]*)"|([^"].*?))\s*$/.exec(body[at].trim());
    const end = open ? closingLine(body, at) : -1;
    if (!open || end === -1) return null;
    steps.push({ title: open[1] ?? open[2], body: trimBlank(body.slice(at + 1, end)) });
    at = end;
  }
  return steps.length > 0 ? steps : null;
}

const writeStepBlock = (steps: Step[]) => `:::steps\n${steps.map(({ title, body }) => [`:::step "${title.replaceAll('"', "'")}"`, ...body, ":::"].join("\n")).join("\n")}\n:::`;

function writeNumberedSteps(steps: Step[]): string {
  return steps
    .map(({ title, body }, index) => {
      const marker = `${index + 1}. `;
      return [`${marker}**${title}**`, ...(body.length > 0 ? ["", ...body.map((line) => (line ? " ".repeat(marker.length) + line : line))] : [])].join("\n");
    })
    .join("\n\n");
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
    case "steps":
      return writeStepBlock(rows.map(({ label, text }) => ({ title: label, body: text ? [text] : [] })));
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

/** The file extension of each language a project can name a file after (the renderer's own table, `codebase.rs`). */
const EXTENSION_OF: Record<string, string> = { rust: "rs", toml: "toml", python: "py", javascript: "js", typescript: "ts", tsx: "tsx", go: "go", bash: "sh", sh: "sh", json: "json", markdown: "md", yaml: "yml", c: "c", cpp: "cpp", java: "java", sql: "sql" };

const FENCE_OPEN = /^(`{3,})\s*([A-Za-z0-9+#_-]*)\s*$/;

/** A fenced code block of one language and nothing else, or `null`. */
function readCode(source: string): { language: string; code: string } | null {
  const lines = source.trim().split("\n");
  const open = FENCE_OPEN.exec(lines[0]);
  if (!open || lines.length < 3 || lines.at(-1)?.trim() !== open[1]) return null;
  return { language: open[2], code: lines.slice(1, -1).join("\n") };
}

/** A `:::codebase` of one file and no walkthrough: the same code, with a name. */
function readSingleFileProject(source: string): { title: string; path: string; language: string; code: string } | null {
  const lines = source.trim().split("\n");
  const open = /^:::codebase(?:\s+"([^"]*)")?\s*$/.exec(lines[0]);
  if (!open || lines.at(-1)?.trim() !== ":::") return null;
  const body = lines.slice(1, -1);
  if (body.some((line) => line.startsWith(":::"))) return null;
  const fence = /^(`{3,})\s*([A-Za-z0-9+#_-]*)\s+filename="([^"]+)"\s*$/.exec(body[0] ?? "");
  if (!fence || body.at(-1)?.trim() !== fence[1] || body.slice(1, -1).some((line) => line.trim() === fence[1])) return null;
  return { title: open[1] ?? "", path: fence[3], language: fence[2], code: body.slice(1, -1).join("\n") };
}

/** A code fence written as a one-file project, named after its language; `null` when the language has no file extension to name it by. */
function writeProject(code: { language: string; code: string }): string | null {
  const extension = EXTENSION_OF[code.language];
  if (!extension) return null;
  const path = `main.${extension}`;
  return `:::codebase "${path}"\n\`\`\`${code.language} filename="${path}"\n${code.code}\n\`\`\`\n:::`;
}

/** The table of a `:::matrix` that is nothing but one, or a table that stands by itself. */
function readBareTable(source: string): string | null {
  const text = source.trim().replace(/^:{3,}\s*matrix[ \t]*\n([\s\S]*?)\n:{3,}$/, "$1").trim();
  return kindOf(text) === "table" && text.split("\n").every((line) => line.trim().startsWith("|")) ? text : null;
}

/** What a block's Markdown is, as far as this module can read it. */
type Read = { shape: Shape; entries: Entries } | { shape: "numbers" | "steps"; steps: Step[] } | { shape: "code"; code: { language: string; code: string } } | { shape: "codebase"; project: { language: string; code: string } };

function read(source: string): Read | null {
  const entries = readEntries(source);
  if (entries) return { shape: entries.shape, entries };
  const lines = source.trim().split("\n");
  const numbered = readNumberedSteps(lines);
  if (numbered) return { shape: "numbers", steps: numbered };
  const steps = readStepBlock(lines);
  if (steps) return { shape: "steps", steps };
  const project = readSingleFileProject(source);
  if (project) return { shape: "codebase", project };
  const code = readCode(source);
  return code ? { shape: "code", code } : null;
}

/** `source` as `to`, or `null` when this block does not fit it (a missing label, a language with no file extension). */
function write(source: string, to: Shape): string | null {
  const table = to === "table" || to === "matrix" ? readBareTable(source) : null;
  if (table) return to === "table" ? table : `:::matrix\n${table}\n:::`;
  const found = read(source);
  if (!found) return null;
  if ("entries" in found) return writeEntries(found.entries, to);
  if ("steps" in found) return to === "steps" ? writeStepBlock(found.steps) : to === "numbers" ? writeNumberedSteps(found.steps) : null;
  if ("code" in found) return to === "codebase" ? writeProject(found.code) : null;
  return to === "code" ? `\`\`\`${found.project.language}\n${found.project.code}\n\`\`\`` : null;
}

/** The shapes this block can become without a model. */
export function shapeOnlyTargets(source: string): Shape[] {
  const from = kindOf(source);
  return from === null ? [] : CONVERSION_MATRIX[from].filter((conversion) => conversion.route === "shape" && write(source, conversion.to) !== null).map((conversion) => conversion.to);
}

/** `source` written as `to`, or `null` when that needs a model or this block does not fit the shape. */
export function convertShapeOnly(source: string, to: Shape): string | null {
  return shapeOnlyTargets(source).includes(to) ? write(source, to) : null;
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
    if (!trimmed || /^\|?[\s:|-]+\|?$/.test(trimmed) || trimmed === ":::" || /^`{3,}/.test(trimmed)) continue;
    const open = DIRECTIVE_OPEN.exec(trimmed);
    if (open) {
      for (const quoted of (open[2] ?? "").matchAll(/"([^"]+)"/g)) found.push(quoted[1]);
      if (TEXT_ARGUMENT.has(open[1]) && open[2]) found.push(open[2]);
      continue;
    }
    const content = trimmed.replace(/^([-*+]|\d+[.)])\s+/, "").replace(/^[#>]+\s*/, "");
    found.push(...content.split(/\s*\|\s*|\s[—–]\s|:\s|(?<=[.!?][*_`"”')]*)\s+/));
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

/** Directives whose body is ordinary Markdown, so a sentence can be put back inside them. */
const PROSE_BODY = new Set(["callout", "aside", "quote", "details"]);

/** `markdown` with a dropped `sentence` put back: inside a callout, quote or details before its closing line, otherwise as a paragraph after it. */
export function keepSentence(markdown: string, sentence: string): string {
  const lines = markdown.trimEnd().split("\n");
  const open = DIRECTIVE_OPEN.exec(lines[0].trim());
  const flat = open && PROSE_BODY.has(open[1]) && lines.at(-1)?.trim() === ":::" && !lines.slice(1, -1).some((line) => line.startsWith(":::"));
  if (flat) return [...lines.slice(0, -1), sentence, ":::"].join("\n");
  return `${lines.join("\n")}\n\n${sentence}`;
}

/** What to tell the assistant when the author wants a result again with nothing dropped. */
export function keepEverySentenceInstruction(dropped: string[]): string {
  return `Keep every sentence of the original text. The last answer left out: ${dropped.map((sentence) => `“${sentence}”`).join(", ")}. Put each of them back in.`;
}

/** What is asked of the model for a conversion that needs wording: every fact stays, only the kind of block changes. */
export function conversionInstruction(from: Shape, to: Shape): string {
  return `Turn this ${nounOf(from)} into another kind of block: ${nameOfKind(to)}. ${kindById(to)?.is ?? ""} Keep every fact, name and number it has; add nothing it does not say, and choose any colour, icon or label only from what it says.`;
}
