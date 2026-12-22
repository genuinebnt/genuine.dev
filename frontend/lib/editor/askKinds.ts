import registry from "./directives.generated.json";
import type { LinePart } from "./askLines";
import { quantities } from "./drawingDrift";

/**
 * What can be tapped in each block that is written as lines, and what is worth asking about it (AGENT-PLAN 70.3, board AskDrawing.html).
 * The parts are read from the block as it is drawn, in the order it is written, so the site's own pages carry nothing for it.
 */

/** A part and every element it is drawn with: a struct's field can run over two rows. */
export type DrawnPart = LinePart & { elements: Element[] };

export type Suggestion = {
  /** What is asked, and what the button says. */
  ask: string;
  /** What in the block led to it. */
  why: string | null;
  /** The part it is about, which is picked when it is tapped; `null` for the block as a whole. */
  part: string | null;
};

type Kind = {
  /** What the block is called in a sentence. */
  noun: string;
  /** What the ask box says before anything is picked. */
  prompt: string;
  parts: (drawn: Element, lines: readonly WrittenLine[]) => DrawnPart[];
  /** Questions about the whole block; `around` is the text next to it. */
  whole: (lines: readonly WrittenLine[], opening: string, around: string) => Omit<Suggestion, "part">[];
  /** Questions about one part. */
  about: (part: LinePart, lines: readonly WrittenLine[]) => Omit<Suggestion, "part">[];
};

type WrittenLine = { line: number; text: string };

/** A block's lines between its fences that say something, by their number in the block. */
function bodyLines(source: string): WrittenLine[] {
  const lines = source.split("\n");
  const last = lines.findLastIndex((line) => /^:{3,}\s*$/.test(line));
  return lines.map((text, index) => ({ line: index + 1, text: text.trim() })).slice(1, last > 0 ? last : undefined).filter(({ text }) => text !== "");
}

const all = (root: Element, selector: string) => [...root.querySelectorAll(selector)];
const wordsOf = (element: Element | null | undefined) => (element?.textContent ?? "").replace(/\s+/g, " ").trim();
const cellsOf = (row: string) => row.replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());

/** Pairs what is drawn with the lines it is written on, one for one. */
const inOrder = (elements: Element[], lines: readonly WrittenLine[], id: string, name: (element: Element, text: string) => string): DrawnPart[] =>
  elements.flatMap((element, index) => {
    if (!lines[index]) return [];
    const called = name(element, lines[index].text);
    return [{ id: `${id}-${called}`, name: called, line: lines[index].line, elements: [element] }];
  });

const EXPLAIN: Omit<Suggestion, "part"> = { ask: "What does it show?", why: "Answers in words, changes nothing" };
const MEANS: Omit<Suggestion, "part"> = { ask: "What does it mean here?", why: "Answers in words, changes nothing" };

const chart: Kind = {
  noun: "chart",
  prompt: "Tap a bar, or ask",
  parts(drawn, lines) {
    const [, ...rows] = lines;
    return all(drawn, ".chart-group").flatMap((group, at) => {
      const row = rows[at];
      if (!row) return [];
      const label = wordsOf(group.querySelector(".chart-label"));
      const bars = all(group, ".chart-bar");
      if (bars.length < 2) return [{ id: `bar-${label}`, name: label, line: row.line, elements: [group] }];
      return bars.map((bar) => {
        const name = `${label}, ${wordsOf(bar.querySelector(".chart-said")).replace(/:$/, "")}`;
        return { id: `bar-${name}`, name, line: row.line, elements: [bar] };
      });
    });
  },
  whole(lines, opening, around) {
    const [, ...rows] = lines;
    const unit = /"[^"]*"\s+(\S+)/.exec(opening)?.[1] ?? null;
    const drawn = new Set(rows.flatMap(({ text }) => cellsOf(text).slice(1).map((cell) => Number(cell.replace(/,/g, "")))));
    const missing = unit === null || unit === "lower" || unit === "higher" ? undefined : quantities(around).find((said) => said.unit === quantities(`1 ${unit}`)[0]?.unit && !drawn.has(said.value));
    const first = rows.map(({ text }) => Number(cellsOf(text)[1]?.replace(/,/g, "")));
    const sorted = first.every((value, at) => at === 0 || value <= first[at - 1]) || first.every((value, at) => at === 0 || value >= first[at - 1]);
    return [
      ...(missing ? [{ ask: `Add the ${missing.said} ${unit} from the text`, why: "The chart does not have it" }] : []),
      ...(!sorted && rows.length > 2 ? [{ ask: "Sort it, largest first", why: null }] : []),
      ...(/\s(?:lower|higher)\s*$/.test(opening) ? [] : [{ ask: "Say which way is better", why: "The chart does not say" }]),
      EXPLAIN,
    ];
  },
  about: (part) => [{ ask: "Check it against the text", why: null }, { ask: `Leave ${part.name.split(",")[0]} out`, why: null }, MEANS],
};

const memory: Kind = {
  noun: "layout",
  prompt: "Tap a field or a gap, or ask",
  parts(drawn, lines) {
    const parts = new Map<string, DrawnPart>();
    const add = (id: string, name: string, line: number, element: Element) => {
      const known = parts.get(id);
      if (known) known.elements.push(element);
      else parts.set(id, { id, name, line, elements: [element] });
    };
    all(drawn, ".mem-block").forEach((block, at) => {
      let before: { name: string; line: number } | null = null;
      for (const cell of all(block, ".mem-cell")) {
        const name = (cell as HTMLElement).dataset.at?.split(" · byte ")[0];
        if (name === undefined) {
          const line = before?.line ?? lines[0]?.line;
          if (line !== undefined) add(`gap-${at}-${before?.name ?? ""}`, before ? `the gap after ${before.name}` : "the gap", line, cell);
          continue;
        }
        const written = lines.find(({ text }) => new RegExp(`^(?:pub\\s+)?${name.replace(/[^\w]/g, "\\$&")}\\s*:`).test(text));
        if (!written) continue;
        before = { name, line: written.line };
        add(`field-${name}`, name, written.line, cell);
      }
    });
    return [...parts.values()];
  },
  whole: (lines) => [
    { ask: "Why are bytes wasted?", why: "Answers in words, changes nothing" },
    ...(lines.some(({ text }) => text.startsWith("compare ")) ? [] : [{ ask: "Compare it with its fields in another order", why: "Shows both layouts" }]),
  ],
  about: (part) => (part.id.startsWith("gap") ? [{ ask: "Why is this gap here?", why: "Answers in words, changes nothing" }, { ask: "Move the fields so it closes", why: null }] : [{ ask: "What if it were smaller?", why: null }, MEANS]),
};

const explore: Kind = {
  noun: "block",
  prompt: "Tap a slider or a result, or ask",
  parts(drawn, lines) {
    const starting = (word: RegExp) => lines.filter(({ text }) => word.test(text));
    return [
      ...inOrder(all(drawn, ".ex-row"), starting(/^\w+\s*=\s*slider\b/), "slider", (row) => wordsOf(row.querySelector(".ex-label"))),
      ...inOrder(all(drawn, ".ex-dots"), starting(/^dots\b/), "dots", () => "the dots"),
      ...inOrder(all(drawn, ".ex-show"), starting(/^show\b/), "show", (shown) => wordsOf(shown.querySelector("span"))),
      ...inOrder(all(drawn, ".ex-say"), starting(/^say\b/), "say", () => "the verdict"),
    ];
  },
  whole: (lines) => [
    ...(lines.some(({ text }) => text.startsWith("say ")) ? [] : [{ ask: "Say where the answer flips", why: "It has no verdict yet" }]),
    { ask: "Start where the text starts", why: "Sets the sliders to the text's example" },
    EXPLAIN,
  ],
  about: (part) => (part.id.startsWith("slider") ? [{ ask: "Start it at the text's number", why: null }, { ask: "Give it a wider range", why: null }, MEANS] : [{ ask: "Say it more plainly", why: null }, MEANS]),
};

/** What Mermaid draws words in: boxes, participants, messages, the words on arrows, and entries of its other charts. */
const MERMAID_WORDS = ".node, .cluster-label, .edgeLabel, .messageText, [data-et='participant'], .taskText, .taskTextOutsideRight, .pieTitleText, .legend, .mindmap-node, .timeline-node, .statediagram-state";

/** The first line that has `words`, quoted or not. */
function lineSaying(words: string, lines: readonly WrittenLine[]): WrittenLine | undefined {
  const plain = (text: string) => text.replace(/<br\s*\/?>|\\n/gi, " ").replace(/["`]/g, "").replace(/\s+/g, " ").toLowerCase();
  const wanted = plain(words);
  return lines.find(({ text }) => plain(text).includes(wanted));
}

const mermaid: Kind = {
  noun: "diagram",
  prompt: "Tap a box or a message, or ask",
  parts(drawn, lines) {
    const parts = new Map<string, DrawnPart>();
    for (const element of all(drawn, MERMAID_WORDS)) {
      const name = wordsOf(element);
      const written = name === "" ? undefined : lineSaying(name, lines);
      // A box holds its label's own group; the outer one is what is tapped.
      if (!written || element.parentElement?.closest(MERMAID_WORDS)) continue;
      const id = `said-${written.line}-${name}`;
      const known = parts.get(id);
      if (known) known.elements.push(element);
      else parts.set(id, { id, name, line: written.line, elements: [element] });
    }
    return [...parts.values()];
  },
  whole: () => [{ ask: "What is missing from it?", why: null }, EXPLAIN],
  about: () => [{ ask: "What if it fails?", why: null }, { ask: "Say it in fewer words", why: null }, { ask: "What does it do here?", why: "Answers in words, changes nothing" }],
};

const timeline: Kind = {
  noun: "timeline",
  prompt: "Tap an entry, or ask",
  parts: (drawn, lines) => inOrder(all(drawn, ".tl-item"), lines, "entry", (item) => wordsOf(item.querySelector(".tl-title"))),
  whole: () => [{ ask: "Add what the text has and this leaves out", why: null }, { ask: "Shorten every description", why: null }, EXPLAIN],
  about: () => [{ ask: "Say it in fewer words", why: null }, { ask: "Add an entry after it", why: null }, MEANS],
};

const matrix: Kind = {
  noun: "table",
  prompt: "Tap a cell, or ask",
  parts(drawn, lines) {
    const rows = lines.filter(({ text }) => !/^\|?[\s:|-]+$/.test(text));
    const head = cellsOf(rows[0]?.text ?? "");
    return all(drawn, "tr").flatMap((row, at) => {
      const written = rows[at];
      if (!written) return [];
      const cells = all(row, "td, th");
      return cells.map((cell, column) => ({
        id: `cell-${at}-${column}`,
        name: at === 0 || column === 0 ? wordsOf(cell) || "the empty cell" : `${wordsOf(cells[0])}, ${head[column] ?? ""}`.replace(/, $/, ""),
        line: written.line,
        elements: [cell],
      }));
    });
  },
  whole: (lines) => [
    ...(lines.some(({ text }) => cellsOf(text).includes("")) ? [{ ask: "Fill the empty cells from the text", why: "Some cells are empty" }] : []),
    { ask: "Add a row the text mentions", why: null },
    EXPLAIN,
  ],
  about: () => [{ ask: "Check it against the text", why: null }, { ask: "Say it in fewer words", why: null }, MEANS],
};

const tabs: Kind = {
  noun: "block",
  prompt: "Tap a tab or a card, or ask",
  parts: (drawn, lines) => [
    ...inOrder(all(drawn, ".tab"), lines.filter(({ text }) => /^:::tab\b(?!s)/.test(text)), "tab", (tab) => wordsOf(tab)),
    ...inOrder(all(drawn, ".concept-card"), lines.filter(({ text }) => /^:::concept\b/.test(text)), "card", (card) => wordsOf(card.querySelector(".concept-name"))),
  ],
  whole: () => [{ ask: "Is a side missing?", why: null }, { ask: "Say each side in fewer words", why: null }, EXPLAIN],
  about: () => [{ ask: "Say it in fewer words", why: null }, { ask: "Add an example", why: null }, MEANS],
};

const KINDS: Record<string, Kind> = { chart, memory, explore, mermaid, timeline, matrix, tabs };

/** Whether a directive is asked about line by line. */
export const isAskedByLine = (directive: string): boolean => Object.hasOwn(KINDS, directive);

export const askPrompt = (directive: string): string => KINDS[directive].prompt;

/** What a block is called in a sentence; one with boxes and arrows is a drawing. */
export const askNoun = (directive: string): string => KINDS[directive]?.noun ?? "drawing";

/** How a block of this kind is written, from the catalogue. */
export const syntaxOf = (directive: string): string => (registry as { directives: { name: string; syntax: string }[] }).directives.find((entry) => entry.name === directive)?.syntax ?? "";

/** Parts go by their names, so one keeps its id when the block is put in another order; two of the same name are told apart by their place. */
function unique(parts: DrawnPart[]): DrawnPart[] {
  const seen = new Map<string, number>();
  return parts.map((part) => {
    const before = seen.get(part.id) ?? 0;
    seen.set(part.id, before + 1);
    return before === 0 ? part : { ...part, id: `${part.id}-${before + 1}` };
  });
}

/** The parts of a block as `drawn` shows them, each with the line it is written on. */
export const tappableParts = (directive: string, drawn: Element, source: string): DrawnPart[] => unique(KINDS[directive].parts(drawn, bodyLines(source)));

/** What is worth asking, read from the block and the text around it: no model call. */
export function lineSuggestions(directive: string, source: string, around: string, picked: LinePart | null): Suggestion[] {
  const kind = KINDS[directive];
  const lines = bodyLines(source);
  const found = picked ? kind.about(picked, lines) : kind.whole(lines, source.split("\n")[0], around);
  return found.slice(0, 3).map((suggestion) => ({ ...suggestion, part: picked?.id ?? null }));
}
