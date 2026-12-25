/**
 * Where the blocks a message asked for (`blockAsk.ts`) stand in its answer: which of them are made already, in the text or as a
 * change that waits for the owner, and which are still to come (board `docs/redesign/ChatBlocks.html`, `.place`).
 */
import { blockOf } from "./askedBlocks";
import type { RunView } from "./reducer";
import type { ToolCall } from "./wire";

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*(\w*)/;
const OPENS = /^\s*(:{3,})\s*([a-z][\w-]*)/;
const CLOSES = /^\s*(:{3,})\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/;

/** A Mermaid drawing and a boxes-and-arrows one are named for what they show. */
function nameOf(directive: string, body: string): string | null {
  if (directive === "mermaid") return /^\s*sequenceDiagram\b/m.test(body) ? "sequence" : /^\s*stateDiagram/m.test(body) ? "states" : "flow";
  if (directive === "flow" && /^\s*@step\b/m.test(body)) return "step-by-step";
  // Plain code; `/code` is a walkthrough, which is another directive.
  if (directive === "code") return null;
  // A table in its frame is still a table.
  if (directive === "matrix") return "table";
  return blockOf(directive)?.name ?? null;
}

/** The finished blocks of a text, by the names they are asked for with. What stands inside another block is part of it. */
export function blocksWritten(markdown: string): string[] {
  const names: string[] = [];
  const found = (directive: string, from: number, to: number) => {
    const name = nameOf(directive, lines.slice(from, to).join("\n"));
    if (name) names.push(name);
  };
  const lines = markdown.split("\n");
  const open: { directive: string; colons: number; from: number }[] = [];
  let fence: { mark: string; says: string; from: number } | null = null;
  lines.forEach((line, at) => {
    const quote = FENCE.exec(line);
    if (fence) {
      if (!quote || quote[1][0] !== fence.mark[0] || quote[1].length < fence.mark.length || line.trim() !== quote[1]) return;
      if (open.length === 0 && fence.says === "mermaid") found("mermaid", fence.from + 1, at);
      fence = null;
      return;
    }
    if (quote) {
      fence = { mark: quote[1], says: quote[2], from: at };
      return;
    }
    const last = open.at(-1);
    const closes = CLOSES.exec(line);
    if (closes) {
      if (!last || closes[1].length < last.colons) return;
      open.pop();
      if (open.length === 0) found(last.directive, last.from + 1, at);
      return;
    }
    const opens = OPENS.exec(line);
    if (opens) open.push({ directive: opens[2], colons: opens[1].length, from: at });
    else if (!last && TABLE_RULE.test(line) && lines[at - 1]?.includes("|")) names.push("table");
  });
  return names;
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** The Markdown a call would put in a post, as far as it tells what blocks are in it. */
function writtenBy({ tool, args }: Pick<ToolCall, "tool" | "args">): string {
  const given = (args ?? {}) as Record<string, unknown>;
  switch (tool) {
    case "docs.insert_block":
      return `::::::${text(given.directive)}\n${text(given.body)}\n::::::`;
    case "docs.insert_diagram":
      return `:::flow\n${Array.isArray(given.steps) && given.steps.length > 0 ? "@step\n" : ""}:::`;
    case "docs.append_text":
      return text(given.markdown);
    case "docs.replace_text":
      return text(given.replacement);
    default:
      return "";
  }
}

/** The one block a call adds to a post, and the words it goes after (none at the end) or, `inPlace`, takes the place of. Null for any other change. */
export function blockAdded(call: Pick<ToolCall, "tool" | "args">): { name: string; after: string; inPlace: boolean } | null {
  if (call.tool !== "docs.insert_block" && call.tool !== "docs.insert_diagram") return null;
  const [name] = blocksWritten(writtenBy(call));
  const { after, in_place } = (call.args ?? {}) as { after?: unknown; in_place?: unknown };
  return name ? { name, after: text(after), inPlace: in_place === true } : null;
}

/**
 * For each thing made, which of the blocks asked for it is, or -1. One of the same name first; the rest are taken in order, because the
 * assistant may answer one kind with another.
 */
export function madeFor(asked: readonly string[], made: readonly string[]): number[] {
  const free = new Set(asked.keys());
  const take = (at: number | undefined) => {
    if (at === undefined) return -1;
    free.delete(at);
    return at;
  };
  const same = made.map((name) => take([...free].find((at) => asked[at] === name)));
  return same.map((at) => (at >= 0 ? at : take([...free][0])));
}

export type Places = {
  /** The blocks asked for that nothing was made for yet, by their place in `asked`. */
  coming: number[];
  /** Which block asked for a call answers, by the call's id. */
  calls: Map<string, number>;
  /** The blocks that stand in the text of the answer. */
  written: string[];
};

/** Sorts what `view` holds onto the blocks asked for. A change the owner refused was made too, so nothing waits in its place; one that failed was not. */
export function placesOf(asked: readonly string[], view: Pick<RunView, "text" | "pending" | "steps" | "denied">): Places {
  const written = blocksWritten(view.text);
  if (asked.length === 0) return { coming: [], calls: new Map(), written };
  const calls = new Map([...view.denied, ...view.steps.filter(({ state }) => state !== "failed"), ...view.pending].map(({ call }) => [call.id, call]));
  const made = [...written.map((name) => ({ name, call: "" })), ...[...calls.values()].flatMap((call) => blocksWritten(writtenBy(call)).map((name) => ({ name, call: call.id })))];
  const which = madeFor(asked, made.map(({ name }) => name));
  return {
    coming: [...asked.keys()].filter((at) => !which.includes(at)),
    calls: new Map(made.flatMap(({ call }, at) => (call && which[at] >= 0 ? [[call, which[at]] as const] : []))),
    written,
  };
}

const ALIKE: Record<string, readonly string[]> = { chart: ["table"], table: ["chart"], sequence: ["flow", "step-by-step"], flow: ["sequence", "step-by-step"] };

/** The kinds that can say the same thing as `name`, offered beside it. */
export const alike = (name: string): readonly string[] => ALIKE[name] ?? ["flow"];
