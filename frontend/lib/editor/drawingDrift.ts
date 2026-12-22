import type { FlowEdit, FlowSpec } from "./renderWasm";

/**
 * "The text says five. The drawing still says 3." (AGENT-PLAN 70.2, board AskDrawing.html): the numbers in a drawing's labels compared
 * with the ones in the text around it. No model call: it says something only when the text gives one other number for the same thing.
 */

const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const TENS: Record<string, number> = { fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90 };

/** Words for the same thing, by the one they are compared as. */
const SAME: Record<string, string> = {
  time: "try", try: "try", tries: "try", attempt: "try", retry: "try", retries: "try",
  ns: "ns", nanosecond: "ns", µs: "µs", μs: "µs", us: "µs", microsecond: "µs", ms: "ms", millisecond: "ms", s: "s", sec: "s", second: "s", min: "min", minute: "min", h: "h", hr: "h", hour: "h", d: "day",
  kb: "kb", kilobyte: "kb", mb: "mb", megabyte: "mb", gb: "gb", gigabyte: "gb", "%": "%", percent: "%",
};
/** Words between a number and what it counts: "five failed tries". */
const BETWEEN = new Set(["failed", "more", "full", "whole", "separate", "different", "concurrent", "parallel", "idle", "waiting", "open", "retry", "delivery"]);
/** A word that follows a number without being what it counts. */
const NOT_COUNTED = new Set(["a", "an", "and", "at", "but", "by", "for", "from", "if", "in", "is", "it", "of", "on", "or", "per", "so", "than", "the", "then", "to", "was", "when", "with", "are", "as", "that"]);
const LIMIT = /(?:\b(?:max(?:imum)?|limit(?:ed)?(?: (?:of|to|is))?|at most|up to|no more than|cap(?:ped)?(?: (?:at|of))?|holds(?: at most| up to)?)|[≤<])\s*$/i;

const NUMBER = new RegExp(`(?<![\\w.,-])(\\d+(?:[.,]\\d+)*|${[...SMALL.slice(1), ...Object.keys(TENS)].join("|")}|twice)(?![\\w]*\\d)\\s*[-×x]?\\s*(%|[a-zµμ]+)?(?:\\s+([a-z]+))?`, "gi");

/** A number as it stands in a text: its value, what it counts, and where its digits are. */
export type Quantity = { value: number; /** What it counts, or `limit` for a bare "max 100". */ unit: string; said: string; start: number; end: number };

/** A number written as a word ("five", "twenty", "twice"), or null. */
export function spelledNumber(word: string): number | null {
  if (word === "twice") return 2;
  const small = SMALL.indexOf(word);
  return small >= 0 ? small : (TENS[word] ?? null);
}

/** A small number as a sentence writes it ("four"), a larger one in digits. */
export const inWords = (count: number): string => SMALL[count] ?? String(count);

function valueOf(written: string): number {
  const word = written.toLowerCase();
  return spelledNumber(word) ?? Number(word.replace(/,(?=\d{3}(?!\d))/g, ""));
}

const unitOf = (word: string) => SAME[word] ?? SAME[word.replace(/s$/, "")] ?? word.replace(/s$/, "");

/** The numbers in `text` that say how many of something. One that counts nothing we can name is left out. */
export function quantities(text: string): Quantity[] {
  return [...text.matchAll(NUMBER)].flatMap((match) => {
    const [, written, next, afterNext] = match;
    const value = valueOf(written);
    if (Number.isNaN(value)) return [];
    const at = { value, said: written, start: match.index, end: match.index + written.length };
    if (written.toLowerCase() === "twice") return [{ ...at, unit: "try" }];
    const word = next?.toLowerCase();
    const counted = word && BETWEEN.has(word) && afterNext ? afterNext.toLowerCase() : word;
    // "three times faster" compares; it does not count.
    if (counted === "times" && /^\s*(?:as|more|less|the|\w+er)\b/i.test(text.slice(match.index).replace(/^\S+\s+times/i, ""))) return [];
    if (counted && !NOT_COUNTED.has(counted)) return [{ ...at, unit: unitOf(counted) }];
    return LIMIT.test(text.slice(0, match.index)) ? [{ ...at, unit: "limit" }] : [];
  });
}

export type Drift = {
  /** The number as the text writes it, and as the drawing does. */
  text: string;
  drawing: string;
  /** What makes the drawing say what the text says. */
  edits: FlowEdit[];
};

/** Where a drawing's words are, and how to write them anew. */
type Words = { words: string; subject: string; write: (words: string) => FlowEdit };

function drawnWords(spec: FlowSpec): Words[] {
  return [
    ...spec.nodes.map((node): Words => ({ words: node.label, subject: node.label.split(/[,(:]/)[0].trim(), write: (label) => ({ do: "rename", id: node.id, label }) })),
    ...spec.edges.flatMap((edge): Words[] => (edge.label ? [{ words: edge.label, subject: "", write: (label) => ({ do: "relabel", from: edge.from, to: edge.to, label }) }] : [])),
  ];
}

const swap = (words: string, { start, end }: Quantity, value: number) => `${words.slice(0, start)}${value}${words.slice(end)}`;
const same = (a: Quantity, b: Quantity) => a.unit === b.unit && a.value === b.value;

/**
 * The first number of the drawing that the text around it contradicts. A bare limit ("max 100") is only compared with a sentence that
 * names its box; when the text also has the drawing's number, or several others, nobody can say which one the drawing means.
 */
export function drawingDrift(spec: FlowSpec, around: string): Drift | null {
  const said = quantities(around);
  for (const { words, subject, write } of drawnWords(spec)) {
    for (const drawn of quantities(words)) {
      const rivals = said.filter((other) => other.unit === drawn.unit && (drawn.unit !== "limit" || sentenceAt(around, other.start).toLowerCase().includes(subject.toLowerCase())));
      const [first] = rivals;
      if (!first || rivals.some((other) => other.value !== first.value) || first.value === drawn.value) continue;
      const steps = spec.steps.map((step) => ({ ...step, text: rewritten(step.text, drawn, first.value) }));
      const about = spec.desc === null ? null : rewritten(spec.desc, drawn, first.value);
      return {
        text: first.said.toLowerCase(),
        drawing: drawn.said,
        edits: [
          write(swap(words, drawn, first.value)),
          ...(steps.some((step, index) => step.text !== spec.steps[index].text) ? [{ do: "steps", steps } as const] : []),
          ...(about !== null && about !== spec.desc ? [{ do: "about", text: about } as const] : []),
        ],
      };
    }
  }
  return null;
}

/** `text` with the same number of the same thing written as `value`. */
function rewritten(text: string, drawn: Quantity, value: number): string {
  return quantities(text)
    .filter((found) => same(found, drawn))
    .reduceRight((words, found) => swap(words, found, value), text);
}

function sentenceAt(text: string, at: number): string {
  const start = Math.max(text.lastIndexOf(". ", at), text.lastIndexOf("\n", at)) + 1;
  const end = text.slice(at).search(/[.!?](?:\s|$)|\n/);
  return text.slice(start, end < 0 ? undefined : at + end);
}
