/**
 * The blocks made of cards, rows or entries whose words are typed where they are shown: which words of each one stand where in the
 * drawn block, and how a change to one is written back. Only the changed card's own lines are rewritten.
 */
import { tokens } from "./blockSettings";

export type Word = {
  /** The element it fills, inside its card; `nth` tells several of the same kind apart. Empty for all that follows the card's first element. */
  at: string;
  nth: number;
  /** What it is, for a screen reader and as the hint while it is empty. */
  label: string;
  text: string;
  /** A card without it is not drawn at all, so it is never written empty. */
  required?: boolean;
  /** The drawing leaves an empty one out: it is made as a paragraph of this class at the end of this element. */
  within?: string;
};

/** One card as written: the blank lines before it, and its own lines. */
export type Card = { lead: string[]; text: string; words: Word[]; /** The heading row of a table: typed in, but not moved or removed. */ fixed: boolean };

type Kind = {
  /** What one of them is called on its buttons. */
  noun: string;
  /** Where they are drawn, and each one in there. */
  list: string;
  item: string;
  /** The directive a card is written as, or `null` when it is one line. */
  child: string | null;
  /** Its text can hold code and other blocks, which are left as they are written. */
  holdsBlocks?: true;
  /** Its words, or `null` when it is written in a way this does not know. */
  read: (text: string) => Word[] | null;
  write: (text: string, words: string[]) => string;
  fresh: () => string;
};

const word = (at: string, label: string, text: string, more: Partial<Word> = {}): Word => ({ at, nth: 0, label, text, ...more });

/** The lines between a card's fences as one line of words, and back. */
const joined = (lines: string[]) => lines.join(" ").replace(/\s+/g, " ").trim().replace(/^\\(?=:::)/, "");
const asLine = (text: string) => text.replace(/^(?=:::)/, "\\").replace(/^(`{3,}|~{3,})/, (run) => run[0]);

/** `:::gitem Name`, its text, `:::`. */
const titled = (child: string, noun: string, list: string, item: string, at: [string, string]): Kind => ({
  noun,
  list,
  item,
  child,
  read: (text) => {
    const lines = text.split("\n");
    // The renderer drops quotes around a bare title.
    return [word(at[0], "Name", lines[0].trim().slice(3 + child.length).trim().replace(/^"+|"+$/g, "")), word(at[1], "Text", joined(lines.slice(1, -1)))];
  },
  write: (_, [name, words]) => [`:::${child} ${name}`.trimEnd(), ...(words ? [asLine(words)] : []), ":::"].join("\n"),
  fresh: () => `:::${child} New ${noun}\n:::`,
});

const fieldsOf = (line: string) => line.split("|").map((field) => field.trim());
const noBars = (value: string) => value.replaceAll("|", "/");
/** Fields with bars between them. Empty ones at the end are left off, but a card with nothing in it is still a line. */
const barLine = (fields: string[]) => fields.join(" | ").trim().replace(/(\s*\|)+$/, "") || "|";

/** `Name | What it is`, on one line. After `before` fields that are not words (an icon), the ones past the words are kept too. */
const piped = (noun: string, list: string, item: string, words: (fields: string[]) => Word[] | null, fresh: string, before = 0): Kind => ({
  noun,
  list,
  item,
  child: null,
  read: (text) => words(fieldsOf(text)),
  write: (text, values) => {
    const fields = fieldsOf(text);
    return barLine([...fields.slice(0, before), ...values.map(noBars), ...(before ? fields.slice(before + values.length) : [])]);
  },
  fresh: () => fresh,
});

/** `blue "Name" "owns: …"`, with `- tag` lines and the rest of the lines as its text. */
const serviceCard: Kind = {
  noun: "card",
  list: ".service-grid",
  item: ".svc-card",
  child: "card",
  read: (text) => {
    const [opening, ...lines] = text.split("\n").slice(0, -1);
    const args = tokens(opening.trim().slice(7));
    if (args.length < 2 || args.length > 3 || args[0].quoted || !args.slice(1).every(({ quoted }) => quoted)) return null;
    return [
      word(".svc-name", "Name", args[1].value),
      word(".svc-owns", "What it owns", args[2]?.value ?? ""),
      word(".svc-details", "Text", joined(lines.filter((line) => !isTag(line)))),
      ...lines.filter(isTag).map((line, nth) => word(".svc-tag", "Tag", line.trim().replace(/^[\s-]+/, ""), { nth })),
    ];
  },
  write: (text, [name, owns, words, ...tags]) => {
    const color = tokens(text.split("\n", 1)[0].trim().slice(7))[0].value;
    const quoted = (value: string) => `"${value.replaceAll('"', "'")}"`;
    return [`:::card ${color} ${quoted(name)} ${quoted(owns)}`, ...tags.map((tag) => `- ${tag}`.trimEnd()), ...(words ? [asLine(words).replace(/^-+\s*/, "")] : []), ":::"].join("\n");
  },
  fresh: () => ':::card blue "New card" ""\n:::',
};
const isTag = (line: string) => line.trim().startsWith("-");

/** `2026 Title — what happened`, or the same with bars, which is what a changed entry becomes: any words fit between them. */
const timelineEntry: Kind = {
  noun: "entry",
  list: ".timeline",
  item: ".tl-item",
  child: null,
  read: (text) => {
    const [year, title, about] = entryFields(text);
    if (!year || !title) return null;
    return [word(".tl-year", "When", year, { required: true }), word(".tl-title", "Title", title, { required: true }), word(".tl-desc", "Text", about ?? "", { within: ".tl-body" })];
  },
  write: (text, values) => barLine([...values.map(noBars), ...entryFields(text).slice(3)]),
  fresh: () => `${new Date().getFullYear()} | New entry`,
};
function entryFields(line: string): string[] {
  if (line.includes("|")) return fieldsOf(line);
  const [, year = "", rest = ""] = /^(\S+)\s+(.*)$/.exec(line.trim()) ?? [];
  // The em dash comes first, then the en dash, then the hyphen, wherever they stand.
  const dash = [" — ", " – ", " - "].find((mark) => rest.includes(mark));
  return dash ? [year, rest.slice(0, rest.indexOf(dash)).trim(), rest.slice(rest.indexOf(dash) + dash.length).trim()] : [year, rest.trim()];
}

/** A row of a Markdown table; a bar inside a cell is written `\|`. */
const tableCells = (line: string) => line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((cell) => cell.trim().replaceAll("\\|", "|"));
const isRule = (line: string) => tableCells(line).every((cell) => /^:?-+:?$/.test(cell));
const matrixRow: Kind = {
  noun: "row",
  list: "table",
  item: "tr",
  child: null,
  read: (text) => tableCells(text).map((cell, nth) => word("th, td", `Column ${nth + 1}`, cell, { nth })),
  write: (_, cells) => `| ${cells.map((cell) => cell.replaceAll("|", "\\|")).join(" | ")} |`,
  fresh: () => "",
};

const FENCE = /^\s*(`{3,}|~{3,})/;
/** A line that Markdown reads as more than words: a list, a quote, a heading, a table, a picture, the start of a block. */
const MORE_THAN_WORDS = /^\s*(?:[-*+>#|]|\d+[.)]\s|:::|!\[|<|`{3,}|~{3,}|\$\$)/;

/** `:::step "Title"`. Its text is typed in place when it is one paragraph of words; anything richer keeps its own lines. */
const step: Kind = {
  noun: "step",
  list: ".steps-wrap > ol",
  item: ":scope > li",
  child: "step",
  holdsBlocks: true,
  read: (text) => {
    const [opening, ...lines] = text.split("\n").slice(0, -1);
    const args = tokens(opening.trim().slice(7));
    if (args[0]?.quoted && args.length > 1) return null;
    const title = word("h4", "Title", args[0]?.quoted ? args[0].value : opening.trim().slice(7).trim(), { required: true });
    const written = lines.join("\n").trim();
    const plain = !/\n\s*\n/.test(written) && !lines.some((line) => MORE_THAN_WORDS.test(line));
    return plain ? [title, word(".step-b > p", "Text", joined(lines), { within: ".step-b" })] : [title];
  },
  write: (text, [title, words]) => {
    const opening = `:::step "${title.replaceAll('"', "'")}"`;
    return words === undefined ? [opening, ...text.split("\n").slice(1)].join("\n") : [opening, ...(words ? [asLine(words)] : []), ":::"].join("\n");
  },
  fresh: () => ':::step "New step"\n:::',
};

/** Where the block that opens at `at` closes, past the blocks and the code inside it; -1 when it does not. */
export function closingLine(lines: readonly string[], at: number): number {
  let depth = 0;
  let fence: string | null = null;
  for (let line = at; line < lines.length; line += 1) {
    const text = lines[line].trim();
    const run = FENCE.exec(text)?.[1];
    if (fence !== null) {
      if (run && run[0] === fence[0] && run.length >= fence.length && text === run) fence = null;
    } else if (run) fence = run;
    else if (text === ":::") {
      depth -= 1;
      if (depth === 0) return line;
    } else if (/^:::[a-z]/.test(text)) depth += 1;
  }
  return -1;
}

const KINDS: Record<string, Kind> = {
  grid: titled("gitem", "card", ".coverage-grid", ".cov-item", [".cov-service", ".cov-impl"]),
  signals: titled("signal", "card", ".decision-grid", ".decision", [".decision-title", "p"]),
  accordion: titled("decision", "decision", ".decision-grid", ".decision", [".decision-title", "p"]),
  cards: serviceCard,
  stack: piped("card", ".stack-grid", ".stack-item", ([name, ...role]) => [word(".stack-crate", "Name", name), word(".stack-role", "What it does", role.join(" | "))], "New name"),
  "meta-pills": piped("fact", ".meta-row", ".meta-pill", ([name, ...value]) => [word("strong", "Label", name), word("", "Value", value.join(" | "))], "New label"),
  "icon-cards": piped("card", ".icard-stack", ".icard", (fields) => (fields.length < 2 ? null : [word(".icard-title", "Title", fields[1], { required: true }), word(".icard-desc", "Text", fields[2] ?? "", { within: ".icard-body" })]), "star | New card | ", 1),
  timeline: timelineEntry,
  matrix: matrixRow,
  steps: step,
};

export type Cards = { kind: Kind; head: string[]; cards: Card[]; /** Lines between the heading row of a table and the rest. */ rule: string | null; tail: string[] };

/** The cards of a block, or `null` for a block that has none or is not written plainly enough to be sure which words are which. */
export function readCards(directive: string, source: string): Cards | null {
  const kind = KINDS[directive];
  const lines = source.replace(/\n+$/, "").split("\n");
  if (!kind || lines.length < 2 || lines.at(-1)?.trim() !== ":::") return null;
  const cards: Card[] = [];
  let lead: string[] = [];
  let rule: string | null = null;
  const inner = lines.slice(1, -1);
  for (let at = 0; at < inner.length; at += 1) {
    const line = inner[at];
    if (!line.trim()) {
      lead.push(line);
      continue;
    }
    if (directive === "matrix" && cards.length === 1 && rule === null) {
      if (!isRule(line)) return null;
      rule = line;
      continue;
    }
    let text = line;
    if (kind.child !== null) {
      if (line.trim().split(/\s/, 1)[0] !== `:::${kind.child}`) return null;
      const end = closingLine(inner, at);
      if (end === -1 || (!kind.holdsBlocks && inner.slice(at + 1, end).some((other) => other.trim().startsWith(":::") || FENCE.test(other)))) return null;
      text = inner.slice(at, end + 1).join("\n");
      at = end;
    }
    const words = kind.read(text);
    if (!words) return null;
    cards.push({ lead, text, words, fixed: directive === "matrix" && cards.length === 0 });
    lead = [];
  }
  if (directive === "matrix" && (rule === null || cards.some((card) => card.words.length !== cards[0].words.length))) return null;
  return { kind, head: lines.slice(0, 1), cards, rule, tail: [...lead, lines[lines.length - 1]] };
}

function writeCards({ head, cards, rule, tail }: Cards): string {
  const lines = cards.flatMap((card, index) => [...card.lead, card.text, ...(index === 0 && rule !== null ? [rule] : [])]);
  return [...head, ...lines, ...tail].join("\n");
}

/** What was typed, as a card can hold it. */
export const cleanWord = (typed: string): string => typed.replace(/\s+/g, " ").trim();

/** The block with one word changed, or `null` when it must not be empty. */
export function writeWord(block: Cards, card: number, index: number, typed: string): string | null {
  const text = cleanWord(typed);
  const { words, text: was } = block.cards[card];
  if (words[index].required && !text) return null;
  const next = block.kind.write(was, words.map((found, at) => (at === index ? text : found.text)));
  return writeCards({ ...block, cards: block.cards.map((found, at) => (at === card ? { ...found, text: next } : found)) });
}

export function addCard(block: Cards): string {
  const columns = block.cards[0]?.words.length ?? 0;
  const text = block.kind === matrixRow ? matrixRow.write("", ["New row", ...Array<string>(columns - 1).fill("")]) : block.kind.fresh();
  return writeCards({ ...block, cards: [...block.cards, { lead: block.cards.at(-1)?.lead ?? [], text, words: [], fixed: false }] });
}

/** The block as it is left: a tag whose words were taken out goes with them. `null` when there is nothing to tidy. */
export function tidyCard(block: Cards, card: number): string | null {
  const { text, words } = block.cards[card];
  if (block.kind !== serviceCard || !words.slice(3).some((tag) => !tag.text)) return null;
  const next = serviceCard.write(text, words.filter((tag, at) => at < 3 || tag.text).map((tag) => tag.text));
  return writeCards({ ...block, cards: block.cards.map((found, at) => (at === card ? { ...found, text: next } : found)) });
}

/** The block with a card put back where it was. */
export const insertCard = (block: Cards, at: number, card: Card): string => writeCards({ ...block, cards: [...block.cards.slice(0, at), card, ...block.cards.slice(at)] });

export const removeCard = (block: Cards, card: number): string => writeCards({ ...block, cards: block.cards.filter((_, at) => at !== card) });

/** The block with one card moved to stand where another one is. */
export function moveCard(block: Cards, from: number, to: number): string {
  const leads = block.cards.map(({ lead }) => lead);
  const cards = [...block.cards];
  cards.splice(to, 0, ...cards.splice(from, 1));
  return writeCards({ ...block, cards: cards.map((card, at) => ({ ...card, lead: leads[at] })) });
}

/** Where in a word's Markdown a place in the same words as drawn is: past the signs (`**`, `` ` ``) that are not shown. */
export function placeInMarkdown(markdown: string, drawn: string, offset: number): number {
  let at = 0;
  for (let shown = 0; shown < offset && at < markdown.length; at += 1) {
    if (markdown[at] === drawn[shown]) shown += 1;
  }
  return at;
}
