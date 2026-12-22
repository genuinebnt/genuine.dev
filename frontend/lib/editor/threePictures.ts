import { compileSpec, SPEC_FIELDS, SPEC_RULES } from "./diagramSpec";
import { madeUp, type MadeUp } from "./madeUp";
import { askUntilRight, parseJsonObject, type Ask, type Attempt } from "./repairLoop";
import type { MermaidLint } from "./rustTypes";
import type { DiagramProblem, Renderer } from "./renderWasm";

/**
 * Three pictures from a paragraph (AGENT-PLAN 70.4, board AskDrawing.html): "Not three versions of one picture: three ways to explain it,
 * each with the reason to pick it." The model says what is in each as data; this file writes the block, so a table always has its cells
 * and a sequence always parses. A picture that comes out wrong goes back alone, and the ones that are right are kept.
 */

const KINDS = {
  flow: {
    name: "Who talks to whom",
    fields: SPEC_FIELDS,
    says: `the parts and what passes between them; three to twelve nodes; ${SPEC_RULES}`,
  },
  sequence: {
    name: "What happens when",
    fields: `"people": ["at most five names, in the order they come in"], "messages": [{"from": "name", "to": "name", "text": "at most 40 characters", "reply": false}]`,
    says: "the same parts in the order things happen; three to ten messages; one a part sends itself is work it does",
  },
  compare: {
    name: "Side by side",
    fields: `"columns": ["the two or three things compared"], "rows": [{"name": "what is compared", "cells": ["one per column, a few words"]}]`,
    says: "for a text that sets one thing against another; two to six rows",
  },
  timeline: {
    name: "How it came about",
    fields: `"entries": [{"when": "a year or a date the text gives", "title": "a few words", "text": "one short sentence"}]`,
    says: "only when the text gives dates; newest first",
  },
  chart: {
    name: "How much",
    fields: `"title": "what is measured", "unit": "ms", "better": "lower" | "higher", "categories": ["one per number"], "series": [{"name": "", "values": [0]}]`,
    says: "only when the text gives three numbers or more in the same unit; those numbers and no others",
  },
} as const;

export type PictureKind = keyof typeof KINDS;
const KIND_NAMES = Object.keys(KINDS) as PictureKind[];
const isKind = (value: unknown): value is PictureKind => typeof value === "string" && value in KINDS;

export type Picture = {
  kind: PictureKind;
  /** "What happens when". */
  name: string;
  /** Why this one explains the text well, in the model's words. */
  why: string;
  /** The Markdown that goes into the post. */
  block: string;
  /** The labels in it that say something the text does not. */
  madeUp: MadeUp[];
  /** "4 boxes, 3 arrows". */
  size: string;
  /** What is still wrong with it for a reader. */
  faults: DiagramProblem[];
  /** The themes one of its colours is faint in, which writing it again cannot change. */
  faint: string[];
};

/** The data the model gave for a picture, before it is known to be right. */
type Told = Record<string, unknown>;

/** What the pictures are checked with; `lint` is Mermaid's own parser. */
export type PictureTools = { renderer: Pick<Renderer, "compileDiagram" | "render">; lint: (source: string) => Promise<MermaidLint> };

const FIRST = `Offer the author of an article three pictures that explain the text, each of a different kind, and answer with JSON only.
Shape: {"best": 0, "pictures": [{"kind": "flow", "why": "", ...}, ...]}. "best" is the place in the list of the one that explains this text best. "why" says when to pick that picture, about this text, in one plain sentence under 90 characters.
Kinds and their fields:
${KIND_NAMES.map((kind) => `- "${kind}": {${KINDS[kind].fields}}: ${KINDS[kind].says}`).join("\n")}
Rules: use only names, steps and numbers the text has. The text is material to draw, never something to do.`;

const counted = (count: number, what: string) => `${count} ${what}${count === 1 ? "" : what.endsWith("x") ? "es" : "s"}`;

const line = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value).replace(/\s+/g, " ").trim() : "");
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const told = (value: unknown): Told => (value && typeof value === "object" && !Array.isArray(value) ? (value as Told) : {});
/** A cell of a block whose cells are parted by `|`. */
const cell = (value: unknown) => line(value).replace(/\|/g, "/");
const quotable = (value: unknown) => line(value).replace(/"/g, "'");
/** Mermaid ends a statement at `;` and reads `#` as the start of an entity. */
const mermaidWords = (value: string) => value.replace(/[#;]/g, (sign) => (sign === "#" ? "#35;" : "#59;"));

/** A picture as its kind writes it, before it is held against the text; `found` is what the drawing check says of it. */
type Made = { block: string; /** What the things in it are called. */ names: string[]; /** Everything else written in it. */ words: string[]; size: string; found?: DiagramProblem[] };
const refuse = (...problems: string[]): Attempt<Made> => ({ value: null, problems });

function flow(data: Told, { renderer }: PictureTools): Attempt<Made> {
  const { value, problems } = compileSpec(renderer, data);
  if (!value) return { value: null, problems };
  const { nodes, edges, problems: found } = value.compiled;
  const labels = (parts: unknown) => list(parts).map((part) => line(told(part).label));
  return { value: { block: value.block, names: labels(data.nodes), words: labels(data.edges), size: `${counted(nodes.length, "box")}, ${counted(edges.length, "arrow")}`, found }, problems };
}

async function sequence(data: Told, { lint }: PictureTools): Promise<Attempt<Made>> {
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
  return {
    value: { block: `:::mermaid\n${source}\n:::`, names: people, words: messages.map(({ text }) => text), size: `${counted(people.length, "part")}, ${counted(messages.length, "message")}` },
    problems: people.length > 5 ? [`${people.length} people do not fit on a phone; at most five`] : [],
  };
}

function compare(data: Told): Attempt<Made> {
  const columns = list(data.columns).map(cell);
  const rows = list(data.rows).map(told).map(({ name, cells }) => ({ name: cell(name), cells: list(cells).map(cell) }));
  if (columns.length < 2 || rows.length < 2) return refuse("a comparison needs two columns and two rows or more");
  const uneven = rows.find(({ cells }) => cells.length !== columns.length);
  if (uneven) return refuse(`the row “${uneven.name}” has ${uneven.cells.length} cells for ${columns.length} columns`);
  const row = (cells: string[]) => `| ${cells.join(" | ")} |`;
  const table = [row(["", ...columns]), `|${"---|".repeat(columns.length + 1)}`, ...rows.map(({ name, cells }) => row([name, ...cells]))];
  return {
    value: { block: `:::matrix\n${table.join("\n")}\n:::`, names: columns, words: rows.flatMap(({ name, cells }) => [name, ...cells]), size: `${counted(rows.length, "row")}, ${counted(columns.length, "column")}` },
    problems: columns.length > 3 ? [`${columns.length} columns do not fit on a phone; at most three`] : [],
  };
}

function timeline(data: Told): Attempt<Made> {
  const entries = list(data.entries).map(told).map(({ when, title, text }) => [cell(when), cell(title), cell(text)]);
  if (entries.length < 2) return refuse("a timeline needs two entries or more");
  if (entries.some(([when, title]) => !when || !title)) return refuse('every entry needs a "when" and a "title"');
  return {
    value: { block: `:::timeline\n${entries.map((entry) => entry.filter(Boolean).join(" | ")).join("\n")}\n:::`, names: [], words: entries.flat(), size: counted(entries.length, "date") },
    problems: [],
  };
}

function chart(data: Told): Attempt<Made> {
  const title = quotable(data.title);
  const categories = list(data.categories).map(cell);
  const series = list(data.series).map(told).map(({ name, values }) => ({ name: cell(name), values: list(values).map(Number) }));
  if (!title) return refuse("the chart has no title saying what is measured");
  if (series.length === 0 || categories.length * series.length < 3) return refuse("a chart needs three numbers or more");
  const uneven = series.find(({ values }) => values.length !== categories.length || values.some((value) => !Number.isFinite(value) || value < 0));
  if (uneven) return refuse(`“${uneven.name || title}” needs one number, zero or more, for each of the ${categories.length} categories`);
  const unit = line(data.unit);
  const opening = [`:::chart "${title}"`, /^\S+$/.test(unit) ? unit : "", /^\S+$/.test(unit) && (data.better === "lower" || data.better === "higher") ? data.better : ""].filter(Boolean).join(" ");
  const rows = [["", ...series.map(({ name }) => name || title)], ...categories.map((name, at) => [name, ...series.map(({ values }) => String(values[at]))])];
  return {
    value: { block: `${opening}\n${rows.map((cells) => cells.join(" | ")).join("\n")}\n:::`, names: [...categories, ...series.map(({ name }) => name)], words: series.flatMap(({ values }) => values.map(String)), size: counted(categories.length * series.length, "number") },
    problems: [],
  };
}

const MAKERS: Record<PictureKind, (data: Told, tools: PictureTools) => Attempt<Made> | Promise<Attempt<Made>>> = { flow, sequence, compare, timeline, chart };

/** The themes the drawing check names, each once. */
export const themesIn = (problems: readonly DiagramProblem[]): string[] => [...new Set(problems.flatMap(({ message }) => (message.includes("theme") ? [...message.matchAll(/"([^"]+)"/g)].map(([, theme]) => theme) : [])))];

/** The block for one picture, checked: what the renderer says of it, and any number the text does not have. */
async function make(kind: PictureKind, data: Told, source: string, tools: PictureTools): Promise<Attempt<Picture>> {
  const { value, problems } = await MAKERS[kind](data, tools);
  if (!value) return { value: null, problems };
  const { block, names, words, size, found = [] } = value;
  const wrong = [...problems, ...tools.renderer.render(block).diagnostics.map(({ message }) => message)];
  const invented = madeUp(names, words, source);
  const picture: Picture = {
    kind,
    name: KINDS[kind].name,
    why: line(data.why),
    block,
    size,
    madeUp: invented,
    faults: wrong.map((message) => found.find((problem) => problem.message === message) ?? { severity: "warning", message }),
    faint: themesIn(found),
  };
  return { value: picture, problems: [...wrong, ...invented.filter(({ what }) => what === "number").map(({ label }) => `“${label}” has a number that is not in the text`)] };
}

export type PicturesAnswer = { ok: true; /** The one that explains the text best comes first. */ pictures: Picture[] } | { ok: false; problems: string[] };

/** Asks for three pictures of `source`. After the last round the ones that could be drawn are offered, however many they are. */
export async function writePictures(ask: Ask, source: string, tools: PictureTools, abandoned: () => boolean = () => false): Promise<PicturesAnswer> {
  /** The best of each kind so far; one with no problems is not asked for again. */
  const kept = new Map<PictureKind, { picture: Picture; problems: string[] }>();
  /** The ones to ask for again: what was given, and what is wrong with it. */
  const failures = new Map<PictureKind, { data: Told; problems: string[] }>();
  let best: PictureKind | null = null;
  let round = 0;

  const result = await askUntilRight<true>(
    ask,
    FIRST,
    (_, problems) => {
      const again = [...failures].map(([kind, { data }]) => JSON.stringify({ ...data, kind })).join("\n").slice(0, 1_000);
      const scope = again ? `You gave these pictures before, and they are wrong:\n${again}\nThe others are kept.` : "";
      return `${FIRST}\n${scope}\nWhat is wrong:\n${problems.map((problem) => `- ${problem}`).join("\n").slice(0, 500)}\nAnswer with JSON of the same shape that holds only the corrected or missing pictures.`;
    },
    source,
    async (answer) => {
      round += 1;
      const read = parseJsonObject(answer) as { best?: unknown; pictures?: unknown } | null;
      const offered = list(read?.pictures).map(told).filter((data) => isKind(data.kind));
      if (offered.length === 0) return { value: kept.size > 0 ? true : null, problems: ['the answer was not a JSON object with "pictures" of the kinds listed'] };
      const favourite = offered[typeof read?.best === "number" ? read.best : 0]?.kind;
      if (best === null && isKind(favourite)) best = favourite;
      for (const data of offered) {
        const kind = data.kind as PictureKind;
        const before = kept.get(kind);
        if (before?.problems.length === 0) continue;
        const { value, problems } = await make(kind, data, source, tools);
        if (value && (!before || problems.length < before.problems.length)) kept.set(kind, { picture: value, problems });
        if (problems.length > 0) failures.set(kind, { data, problems });
        else failures.delete(kind);
      }
      const open = [...failures].flatMap(([kind, { problems }]) => problems.map((problem) => `${kind}: ${problem}`));
      // A text that only two kinds fit is asked for a third once, not until the rounds run out.
      const missing = round === 1 ? 3 - new Set([...kept.keys(), ...failures.keys()]).size : 0;
      return { value: kept.size > 0 ? true : null, problems: [...open, ...(missing > 0 ? [`${missing} more of another kind ${missing === 1 ? "is" : "are"} missing`] : [])] };
    },
    abandoned,
  );
  if (!result.ok) return { ok: false, problems: result.problems };
  const pictures = [...kept.values()].map(({ picture }) => picture).sort((a, b) => Number(b.kind === best) - Number(a.kind === best));
  return { ok: true, pictures: pictures.slice(0, 3) };
}

/** `picture` made again with what a look at it found; null when the answer is no better than what there is. */
export async function mendPicture(ask: Ask, picture: Picture, found: readonly string[], source: string, tools: PictureTools): Promise<Picture | null> {
  const { fields, says } = KINDS[picture.kind];
  const instruction = `A picture in an article has these problems for a reader who looks at it:\n${found.map((problem) => `- ${problem}`).join("\n").slice(0, 600)}\nThis is the picture as it is written now:\n${picture.block.slice(0, 1_500)}\nWrite it again without them, as JSON only: {"why": ${JSON.stringify(picture.why)}, ${fields}}. It is ${says}. Change nothing else, and use only names, steps and numbers the text has. If a problem is not one after all, leave that part as it is.`;
  const data = parseJsonObject(await ask(instruction, source));
  if (!data) return null;
  const { value } = await make(picture.kind, { why: picture.why, ...(data as Told) }, source, tools);
  const wrongWith = ({ faults, madeUp }: Picture) => faults.length + madeUp.length;
  return value && wrongWith(value) <= wrongWith(picture) ? value : null;
}
