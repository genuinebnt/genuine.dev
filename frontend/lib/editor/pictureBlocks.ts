import { plural } from "../plural";
import { compileSpec } from "./diagramSpec";
import type { Attempt } from "./repairLoop";
import type { MermaidLint } from "./rustTypes";
import type { DiagramProblem, Renderer } from "./renderWasm";

/**
 * The blocks a picture is written as, from data the model gave. The model never writes the Markdown: a table always has its cells, a
 * sequence always parses, and a chart has no number that was not given.
 */

/** The data the model gave for a picture, before it is known to be right. */
export type Told = Record<string, unknown>;

export const line = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value).replace(/\s+/g, " ").trim() : "");
export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const told = (value: unknown): Told => (value && typeof value === "object" && !Array.isArray(value) ? (value as Told) : {});
/** A cell of a block whose cells are parted by `|`. */
const cell = (value: unknown) => line(value).replace(/\|/g, "/");
export const quotable = (value: unknown) => line(value).replace(/"/g, "'");
/** Mermaid ends a statement at `;` and reads `#` as the start of an entity. */
const mermaidWords = (value: string) => value.replace(/[#;]/g, (sign) => (sign === "#" ? "#35;" : "#59;"));
/** A number as given; `null` and an empty string are none, and never zero. */
const numberOf = (value: unknown) => (typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : Number.NaN);

/** A picture as its kind writes it; `found` is what the drawing check says of it. */
export type Made = { block: string; /** What the things in it are called. */ names: string[]; /** Everything else written in it. */ words: string[]; /** "4 boxes, 3 arrows". */ size: string; found?: DiagramProblem[] };
export const refuse = (...problems: string[]): Attempt<Made> => ({ value: null, problems });
const made = (value: Made): Attempt<Made> => ({ value, problems: [] });

export function flowBlock(data: Told, renderer: Pick<Renderer, "compileDiagram">): Attempt<Made> {
  const { value, problems } = compileSpec(renderer, data);
  if (!value) return { value: null, problems };
  const { nodes, edges, problems: found } = value.compiled;
  const labels = (parts: unknown) => list(parts).map((part) => line(told(part).label));
  return { value: { block: value.block, names: labels(data.nodes), words: labels(data.edges), size: `${plural(nodes.length, "box", "boxes")}, ${plural(edges.length, "arrow")}`, found }, problems };
}

export async function sequenceBlock(data: Told, lint: (source: string) => Promise<MermaidLint>): Promise<Attempt<Made>> {
  const messages = list(data.messages).map(told).map(({ from, to, text, reply }) => ({ from: line(from), to: line(to), text: line(text), reply: reply === true }));
  if (messages.length < 2) return refuse("a sequence needs two messages or more");
  const people = list(data.people).map(line).filter(Boolean);
  const strangers = [...new Set(messages.flatMap(({ from, to }) => [from, to]))].filter((name) => !people.includes(name));
  if (strangers.length > 0) return refuse(`the messages name ${strangers.map((name) => `“${name}”`).join(", ")}, not in "people"`);
  const wordless = messages.some(({ text }) => !text);
  if (wordless) return refuse("a message has no text");
  const id = (name: string) => `p${people.indexOf(name) + 1}`;
  const source = [
    "sequenceDiagram",
    ...people.map((name) => `  participant ${id(name)} as ${mermaidWords(name)}`),
    ...messages.map(({ from, to, text, reply }) => `  ${id(from)}${reply ? "-->>" : "->>"}${id(to)}: ${mermaidWords(text)}`),
  ].join("\n");
  const linted = await lint(source);
  if (!linted.ok) return refuse(`the sequence could not be read: ${linted.message}`);
  return made({ block: `:::mermaid\n${source}\n:::`, names: people, words: messages.map(({ text }) => text), size: `${plural(people.length, "part")}, ${plural(messages.length, "message")}` });
}

/** `header` names every column, the one with the row names too. */
export function tableBlock(data: Told): Attempt<Made> {
  const header = list(data.header).map(cell);
  const rows = list(data.rows).map((cells) => list(cells).map(cell));
  if (header.length < 2 || rows.length < 1) return refuse("a table needs two columns and a row or more");
  const uneven = rows.find((cells) => cells.length !== header.length);
  if (uneven) return refuse(`the row “${uneven[0] ?? ""}” has ${uneven.length} cells for ${header.length} columns`);
  const row = (cells: string[]) => `| ${cells.join(" | ")} |`;
  return made({
    block: `:::matrix\n${[row(header), `|${"---|".repeat(header.length)}`, ...rows.map(row)].join("\n")}\n:::`,
    names: header.slice(1),
    words: rows.flat(),
    size: `${plural(rows.length, "row")}, ${plural(header.filter((name, at) => at > 0 || name).length, "column")}`,
  });
}

export function timelineBlock(data: Told): Attempt<Made> {
  const entries = list(data.entries).map(told).map(({ when, title, text }) => [cell(when), cell(title), cell(text)]);
  if (entries.length < 2) return refuse("a timeline needs two entries or more");
  if (entries.some(([when, title]) => !when || !title)) return refuse('every entry needs a "when" and a "title"');
  return made({ block: `:::timeline\n${entries.map((entry) => entry.filter(Boolean).join(" | ")).join("\n")}\n:::`, names: [], words: entries.flat(), size: plural(entries.length, "date") });
}

export function chartBlock(data: Told): Attempt<Made> {
  const title = quotable(data.title);
  const categories = list(data.categories).map(cell);
  const series = list(data.series).map(told).map(({ name, values }) => ({ name: cell(name), values: list(values).map(numberOf) }));
  if (!title) return refuse("the chart has no title saying what is measured");
  if (series.length === 0 || categories.length * series.length < 2) return refuse("a chart needs two numbers or more");
  const uneven = series.find(({ values }) => values.length !== categories.length || values.some((value) => !Number.isFinite(value) || value < 0));
  if (uneven) return refuse(`“${uneven.name || title}” needs one number, zero or more, for each of the ${categories.length} categories`);
  const unit = line(data.unit);
  const opening = [`:::chart "${title}"`, /^\S+$/.test(unit) ? unit : "", /^\S+$/.test(unit) && (data.better === "lower" || data.better === "higher") ? data.better : ""].filter(Boolean).join(" ");
  // A line that opens with a pipe is read as a Markdown row, so a cell with nothing in it needs one before it to count.
  const rows = [[cell(data.by) || "| ", ...series.map(({ name }) => name || title)], ...categories.map((name, at) => [name, ...series.map(({ values }) => String(values[at]))])];
  return made({ block: `${opening}\n${rows.map((cells) => cells.join(" | ")).join("\n")}\n:::`, names: [cell(data.by), ...categories, ...series.map(({ name }) => name)], words: series.flatMap(({ values }) => values.map(String)), size: plural(categories.length * series.length, "number") });
}

/** `problem` says why TeX cannot be drawn, or null. */
export async function formulaBlock(data: Told, problem: (tex: string) => Promise<string | null>): Promise<Attempt<Made>> {
  const tex = typeof data.tex === "string" ? data.tex.replace(/^\s*\$+|\$+\s*$/g, "").replace(/\n\s*\n/g, "\n").trim() : "";
  if (!tex) return refuse('the formula has no "tex"');
  const wrong = await problem(tex);
  return wrong ? refuse(`the formula cannot be drawn: ${wrong}`) : made({ block: `:::math\n${tex}\n:::`, names: [], words: [], size: "" });
}

export function codeBlock(data: Told): Attempt<Made> {
  const code = typeof data.code === "string" ? data.code.replace(/^\s*\n|\s+$/g, "") : "";
  if (!code) return refuse('there is no "code"');
  const fence = "`".repeat(Math.max(2, ...[...code.matchAll(/`+/g)].map(([run]) => run.length)) + 1);
  const language = /^[\w+#-]+$/.exec(line(data.language).toLowerCase())?.[0] ?? "text";
  return made({ block: `${fence}${language}\n${code}\n${fence}`, names: [], words: [], size: plural(code.split("\n").length, "line") });
}

export function stepsBlock(data: Told): Attempt<Made> {
  const steps = list(data.steps).map(told).map(({ title, text }) => ({ title: quotable(title), text: line(text).replace(/^:+/, "") }));
  if (steps.length < 2 || steps.some(({ title }) => !title)) return refuse("steps need two or more, each with a title");
  return made({ block: `:::steps\n${steps.map(({ title, text }) => [`:::step "${title}"`, text, ":::"].filter(Boolean).join("\n")).join("\n")}\n:::`, names: steps.map(({ title }) => title), words: steps.map(({ text }) => text), size: plural(steps.length, "step") });
}

export function memoryBlock(data: Told): Attempt<Made> {
  const name = line(data.name).replace(/\s/g, "");
  const fields = list(data.fields).map(told).map(({ name, type }) => ({ name: line(name).replace(/\s/g, "_"), type: line(type) }));
  if (!name || fields.length === 0 || fields.some(({ name, type }) => !name || !type)) return refuse("a layout needs the struct's name, and a name and a type for every field");
  const repr = line(data.repr);
  const opening = `struct ${name}${/^[\w()]+$/.test(repr) ? ` repr=${repr}` : ""}`;
  return made({ block: `:::memory\n${opening}\n${fields.map(({ name, type }) => `  ${name}: ${type}`).join("\n")}\n:::`, names: fields.map(({ name }) => name), words: fields.map(({ type }) => type), size: plural(fields.length, "field") });
}
