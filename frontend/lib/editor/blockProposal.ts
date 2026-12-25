import registry from "./directives.generated.json";
import { askedAgain, askUntilRight, parseJsonObject, type Ask, type Attempt } from "./repairLoop";
import type { Renderer } from "./renderWasm";

/**
 * Schema-aware block generation (AGENT-PLAN W9). For a directive the registry knows, the model fills in the arguments the entry lists
 * and the block's inner text; the renderer writes the opening line from them, so an argument the directive does not take, a value
 * outside a choice or a missing required one cannot reach the document. A refusal goes back to the model with its reason.
 */

type ArgKind = "word" | "quoted" | "number" | "text" | { choice: string[] } | { flag: string };
type Entry = { name: string; content: boolean; summary: string; syntax: string; example: string; args: { name: string; kind: ArgKind; required: boolean }[] };

const ENTRIES = (registry as { directives: Entry[] }).directives;

/** The registry's entry for a block the model can propose, or `undefined` for one it must still write as free Markdown. */
export function proposableEntry(name: string): Entry | undefined {
  return ENTRIES.find((entry) => entry.name === name && entry.content);
}

function describeArg(arg: Entry["args"][number]): string {
  const kind = typeof arg.kind === "string" ? (arg.kind === "number" ? "a whole number" : arg.kind === "quoted" || arg.kind === "text" ? "text" : "one word") : "choice" in arg.kind ? `one of ${arg.kind.choice.join(", ")}` : "true or false";
  return `"${arg.name}" (${arg.required ? "required" : "optional"}, ${kind})`;
}

/** What the model is told for one directive: its purpose, syntax and arguments from the registry, and the JSON it must answer with. */
export function blockProposalInstruction(entry: Entry, task: string): string {
  const args = entry.args.length ? `Arguments: ${entry.args.map(describeArg).join("; ")}. Leave out an optional one you do not need.` : "It takes no arguments.";
  return `${task}
Write it as a :::${entry.name} block (${entry.summary}). Syntax: ${entry.syntax}
${args}
Answer with JSON only: {"args": {…}, "body": "the block's inner text, exactly as the syntax describes, without the :::${entry.name} line or the closing :::"}.
Example of the finished block:
${entry.example}`;
}

export type Proposed = { ok: true; markdown: string; tries: number } | { ok: false; problems: string[]; tries: number };

/** Looks at a block the renderer wrote: `value` is it when it can be used, `problems` what a second try should put right. */
export type CheckProposed = (markdown: string) => Attempt<string> | Promise<Attempt<string>>;

const asItIs: CheckProposed = (markdown) => ({ value: markdown, problems: [] });

/** Asks for the arguments and body of a `directive` block that does `task` to `text`, and returns the Markdown the renderer wrote from them. */
export async function proposeBlock(ask: Ask, renderer: Pick<Renderer, "blockMarkdown">, directive: string, task: string, text: string, abandoned: () => boolean = () => false, check: CheckProposed = asItIs): Promise<Proposed> {
  const entry = proposableEntry(directive);
  if (!entry) return { ok: false, problems: [`\`:::${directive}\` is not a block the model can propose`], tries: 0 };
  const first = blockProposalInstruction(entry, task);
  const result = await askUntilRight<string>(
    ask,
    first,
    askedAgain(first),
    text,
    (answer) => {
      const proposal = parseJsonObject(answer) as { args?: Record<string, unknown>; body?: unknown } | null;
      if (!proposal) return { value: null, problems: ["the answer was not a JSON object"] };
      if (typeof proposal.body !== "string") return { value: null, problems: ['"body" must be text'] };
      const written = renderer.blockMarkdown({ directive, args: proposal.args ?? {}, body: proposal.body });
      return "error" in written ? { value: null, problems: [written.error] } : check(written.ok);
    },
    abandoned,
  );
  return result.ok ? { ok: true, markdown: result.value, tries: result.tries } : result;
}
