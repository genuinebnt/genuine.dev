import { blockBody } from "./askLines";
import { STEP_RULES, STEP_SHAPE } from "./askStepped";
import { aNoun, BLOCK_KINDS, kindById, kindOf, nameOfKind } from "./blockKinds";
import { proposeBlock, type CheckProposed } from "./blockProposal";
import { targetIds, writeChoreography } from "./choreography";
import { convertShapeOnly } from "./convert";
import { fixable, SPEC_FIELDS, SPEC_RULES } from "./diagramSpec";
import { drawnWords, flowchartWords, missingWords, sketch } from "./drawingRecipe";
import { mermaidSources, toySources } from "./proposalChecks";
import { askedAgain, askUntilRight, parseJsonObject, type Ask, type Attempt } from "./repairLoop";
import type { Renderer } from "./renderWasm";
import type { MermaidLint } from "./rustTypes";
import { extractSvg } from "./svgClean";
import type { Tried } from "../toy/trial";

/**
 * A whole block of any kind, made from the block or the text in `source`. What the two kinds have in common decides nothing here: the model
 * reads what the old one says and writes the new one in the way its kind is written, and the renderer says whether it did. A block that is
 * not the kind that was asked for, or cannot be drawn, is never returned.
 */

export type Wanted = {
  source: string;
  /** The kind it becomes. */
  to: string;
  /** What the author typed. */
  question: string;
  /** Whether they asked for the other kind and nothing more, so that an exact conversion does it. */
  bare?: boolean;
};

export type WrittenKind = { ok: true; block: string; /** Words of the old drawing or table that the new block lacks. */ missing: string[]; tries: number } | { ok: false; problems: string[] };

export type KindRenderer = Pick<Renderer, "blockMarkdown" | "render" | "proposalProblems" | "editFlow" | "compileStepped" | "compileChoreography">;

/** What only the page can check: Mermaid's own parser, and a toy in its frame. */
export type PageChecks = { lint: (source: string) => Promise<MermaidLint>; tryToy: (source: string) => Promise<Tried> };

const THIS_PAGE: PageChecks = {
  lint: async (source) => (await import("./rustTypes")).lintMermaid(source),
  tryToy: async (source) => (await import("../toy/trial")).tryToy(source),
};

export async function writeKind(ask: Ask, renderer: KindRenderer, { source, to, question, bare = false }: Wanted, abandoned: () => boolean = () => false, page: PageChecks = THIS_PAGE): Promise<WrittenKind> {
  const kind = kindById(to);
  if (!kind) return { ok: false, problems: [`${nameOfKind(to)} cannot be written from another block`] };
  const exact = bare ? convertShapeOnly(source, kind.id) : null;
  if (exact) return { ok: true, block: exact, missing: [], tries: 0 };

  const old = readOld(renderer, source);
  const { text } = old;
  // The steps are the order, so a number that only says it has no place on their arrows.
  const words = kind.id === "step-by-step" ? old.words.map((word) => word.replace(/^\d+[.):]\s+(?=\S)/, "")) : old.words;
  const task = taskOf(kindOf(source), kind.id, question);
  const check: CheckProposed = async (block) => {
    const wrong = await problemsOf(renderer, page, source, block, kind.id);
    return wrong.length > 0 ? { value: null, problems: wrong } : { value: block, problems: [...looksWrong(renderer, block, kind.id), ...lacking(words, block)] };
  };

  const written = await (kind.id === "step-by-step" ? writeSteps(ask, renderer, source, task, text, words, abandoned) : kind.directive ? proposeBlock(ask, renderer, kind.directive, kind.written ? `${task}\nIt is written as ${kind.written}.` : task, text, abandoned, check) : writeMarkdown(ask, `${task}\nIt is written as ${kind.written}. Answer with it alone: no words before or after it.`, text, check, abandoned));
  return written.ok ? { ok: true, block: written.markdown, missing: missingWords(words, written.markdown), tries: written.tries } : { ok: false, problems: written.problems };
}

/** Has the model name the kind a question asks for when its words name none, or `null` when it asks for no other kind after all. */
export async function pickKind(ask: Ask, source: string, question: string): Promise<string | null> {
  const from = kindOf(source);
  const others = BLOCK_KINDS.filter(({ id, target }) => target && id !== from);
  const instruction = `The author of an article wants this block to become another kind of block. They asked: ${question}
Which kind do they mean? Answer with JSON only: {"to": "id"}, or {"to": null} when they want this block changed and not replaced.
${others.map(({ id, label, is }) => `${id} (${label}): ${is}`).join("\n")}`;
  const { to } = (parseJsonObject(await ask(instruction, source.slice(0, PICK_ROOM))) ?? {}) as { to?: unknown };
  return typeof to === "string" ? (others.find(({ id }) => id === kindById(to)?.id)?.id ?? null) : null;
}

/** Enough of a block to tell what it is about. */
const PICK_ROOM = 4_000;

function taskOf(from: string | null, to: string, question: string): string {
  const old = from === null ? "running text from an article" : `a block of an article, ${aNoun(from)}: ${kindById(from)?.is ?? ""}`;
  return `The text is ${old}
Write what it says as another kind of block, ${nameOfKind(to)}: ${kindById(to)?.is ?? ""}${from === "sequence" && BOXED.has(to) ? `\n${ONE_BOX_EACH}` : ""}
Keep every fact, name and number it has, in its own words where they fit. Add nothing it does not say.
The author asked: ${question}`;
}

/** Kinds of boxes with arrows between them. */
const BOXED = new Set(["flow", "step-by-step"]);
/** Told only to keep the order, a model makes a box of every message, and who talks to whom is lost. */
const ONE_BOX_EACH = "Each participant is one box, however many messages it has. Each message is an arrow from the box that sends it to the box that gets it, with the message's words on the arrow.";

const lacking = (words: string[], block: string) => missingWords(words, block).map((word) => `“${word}” is in the old block but not in your answer`);

type Block = { ok: true; markdown: string; tries: number } | { ok: false; problems: string[] };

async function writeMarkdown(ask: Ask, first: string, text: string, check: CheckProposed, abandoned: () => boolean): Promise<Block> {
  const again = (answer: string, problems: string[]) => askedAgain(first)(answer, problems).replace(/Answer with the corrected JSON only\.$/, "Answer with the corrected block only.");
  const result = await askUntilRight(ask, first, again, text, (answer) => check(unwrapped(answer)), abandoned);
  return result.ok ? { ok: true, markdown: result.value, tries: result.tries } : result;
}

/** An answer without the fence a model may put round Markdown. */
const unwrapped = (answer: string) => /^```(?:markdown|md)\s*\n([\s\S]*?)\n```$/.exec(answer.trim())?.[1].trim() ?? answer.trim();

/** Whether `block` is a `kind`: a Mermaid diagram may be any that Mermaid has, and running text has no kind of its own. */
export function isOfKind(block: string, kind: string): boolean {
  const got = kindOf(block);
  return got === (kind === "prose" ? null : kind) || (kind === "mermaid" && kindById(got ?? "")?.directive === kind);
}

/** Why `block` cannot take the place of `source` as a `kind`; empty when it can. */
async function problemsOf(renderer: KindRenderer, page: PageChecks, source: string, block: string, kind: string): Promise<string[]> {
  const got = kindOf(block);
  if (!isOfKind(block, kind)) return [`the answer is ${got === null ? "running text" : aNoun(got)}, and not ${aNoun(kind)}`];
  const { diagnostics, html } = renderer.render(block);
  const problems = [...diagnostics.map(({ message }) => message), ...offencesOf(renderer, block, source)];
  for (const drawn of problems.length > 0 ? [] : mermaidSources(html)) {
    const lint = await page.lint(drawn);
    if (!lint.ok) problems.push(lint.message);
  }
  for (const toy of problems.length > 0 ? [] : toySources(html)) {
    const { problem } = await page.tryToy(toy);
    if (problem) problems.push(problem);
  }
  return problems;
}

/**
 * What bars `block` from being shown in the place of `source`. The site lays a flow out, so where its words stand is not the model's to
 * put right: `looksWrong` has it try shorter ones.
 */
export const offencesOf = (renderer: Pick<Renderer, "proposalProblems">, block: string, source: string): string[] =>
  renderer.proposalProblems(block, source).filter((offence) => kindOf(block) !== "flow" || !offence.startsWith("a drawing where "));

/** Kinds that are written as code, where a line is not a sentence. */
const CODED = new Set(["code", "codebase", "trace", "toy", "math", ...BLOCK_KINDS.filter(({ group }) => group === "Diagrams").map(({ id }) => id)]);

/** Whether a block is written as code, so that its lines are not sentences. */
export const isCoded = (block: string): boolean => CODED.has(kindOf(block) ?? "");

/** What a reader would see wrong in a drawing the site lays out itself. */
function looksWrong(renderer: KindRenderer, block: string, kind: string): string[] {
  const read = kind === "flow" ? renderer.editFlow(block) : null;
  return read && "ok" in read ? [...new Set([...fixable(read.ok.drawn.wide.problems), ...fixable(read.ok.drawn.narrow?.problems ?? [])])] : [];
}

const STEPS = `Answer with JSON only: the boxes once, then what happens at each step.
Shape: {${SPEC_FIELDS.slice(SPEC_FIELDS.indexOf('"nodes"'), SPEC_FIELDS.indexOf(', "edges"'))}, "steps": [${STEP_SHAPE}]}.
Rules: ${SPEC_RULES}. Three to eight steps, in the order things happen, each with ${STEP_RULES} Leave out numbers that only say the order (“1. poll”): the steps do. The site draws the boxes, puts them where they fit, and shows each step after the one before.`;

/** The drawing itself is kept when it has parts to show one after another; anything else is drawn anew from its boxes and arrows. */
async function writeSteps(ask: Ask, renderer: KindRenderer, source: string, task: string, text: string, words: string[], abandoned: () => boolean): Promise<Block> {
  const svg = kindOf(source) === "diagram" ? extractSvg(source)?.svg : undefined;
  if (svg && targetIds(svg).length > 2) {
    const told = await writeChoreography(ask, renderer, svg, `${task}\n\n${text}`, abandoned);
    return told.ok ? { ok: true, markdown: told.compiled.block, tries: told.tries } : told;
  }
  const first = `${task}\n${STEPS}`;
  const result = await askUntilRight<string>(
    ask,
    first,
    askedAgain(first),
    text,
    (answer): Attempt<string> => {
      const spec = parseJsonObject(answer);
      if (!spec) return { value: null, problems: ["the answer was not a JSON object"] };
      const drawn = renderer.compileStepped(spec);
      if ("error" in drawn) return { value: null, problems: drawn.error };
      const { block } = drawn.ok;
      const refused = [...renderer.render(block).diagnostics.map(({ message }) => message), ...offencesOf(renderer, block, source)];
      return { value: refused.length > 0 ? null : block, problems: [...refused, ...fixable(drawn.ok.problems), ...lacking(words, block)] };
    },
    abandoned,
  );
  return result.ok ? { ok: true, markdown: result.value, tries: result.tries } : result;
}

/** What the model reads of the old block, and the words the new one is held to: those a reader saw in it as names and numbers. */
function readOld(renderer: KindRenderer, source: string): { text: string; words: string[] } {
  const kind = kindOf(source);
  if (kind === "step-by-step") return { text: stepsInWords(source), words: drawnWords(source) };
  if (kind === "diagram" || kind === "safe-svg") {
    const svg = extractSvg(source)?.svg ?? source;
    return { text: sketch(svg), words: drawnWords(svg) };
  }
  if (kind === "flow") {
    const read = renderer.editFlow(source);
    return { text: source, words: "ok" in read ? [...read.ok.spec.nodes.map(({ label }) => label), ...read.ok.spec.edges.flatMap(({ label }) => label ?? [])] : [] };
  }
  if (kind === "sequence" || kind === "states" || kind === "mermaid") return { text: source, words: mermaidWords(kind, blockBody(source)) };
  return { text: source, words: kind !== null && CELLED.has(kind) ? cells(source) : [] };
}

/** The kinds whose lines are cells between `|`. */
const CELLED = new Set(["chart", "table", "matrix", "timeline", "stack", "meta-pills"]);
const cells = (source: string) => {
  const lines = source.split("\n").filter((line) => !/^\s*(?::{3,}|\|?[\s:|-]+$)/.test(line));
  return [...new Set(lines.flatMap((line) => line.split("|")).map((cell) => cell.replace(/[*_`]/g, "").trim()).filter(Boolean))];
};

/** What the parts of a Mermaid diagram are called, and what its arrows say. */
export function mermaidWords(kind: string, source: string): string[] {
  if (kind === "mermaid") return flowchartWords(source);
  const lines = source.split("\n").map((line) => line.trim());
  const named = new Map(lines.flatMap((line) => {
    const [, id, called] = /^(?:(?:create\s+)?(?:participant|actor)\s+(\S+)(?:\s+as\s+(.+))?)$/.exec(line) ?? [];
    const [, label, state] = /^state\s+"([^"]+)"\s+as\s+(\S+)/.exec(line) ?? [];
    return id ? [[id, called ?? id] as const] : label ? [[state, label] as const] : [];
  }));
  const words = [...named.values(), ...lines.flatMap((line) => {
    const [, from, to, says] = /^(.+?)\s*(?:-->>|->>|-->|->|--x|-x|--\)|-\))\s*[+-]?\s*([^:]+?)\s*(?::\s*(.+))?$/.exec(line) ?? [];
    return from ? [named.get(from) ?? from, named.get(to) ?? to, says ?? ""] : [];
  })];
  return [...new Set(words.map((word) => word.replace(/<br\s*\/?>/gi, " ").replace(/#35;/g, "#").replace(/#59;/g, ";").trim()).filter(Boolean))];
}

/** A drawing told in steps, as its captions with what each step shows. */
function stepsInWords(source: string): string {
  const steps = source.split(/^:{3,}\s*step\b/m).slice(1);
  return steps.map((step, index) => `Step ${index + 1}: ${/"([^"]*)"/.exec(step.split("\n", 1)[0])?.[1] ?? ""}\nIt shows: ${drawnWords(step).join(", ")}\nIts parts: ${targetIds(step).join(", ")}`).join("\n\n");
}
