import { askFlow, previewProposal, type FlowPart } from "./askFlow";
import { isAskedByLine, syntaxOf } from "./askKinds";
import { askLines, blockBody, tickedLines, type LinePart } from "./askLines";
import type { Ask } from "./repairLoop";
import type { Renderer } from "./renderWasm";

/**
 * One way to ask about any visual block, whatever it is written as (AGENT-PLAN 70.3): a drawing changes by edits to its recipe, every other
 * kind by changes to its lines. Both come back as words with a tick each, and as the block with some of the ticks on.
 */

export type AskedPart = FlowPart | LinePart;

/** The block with some changes made. `held` are the ticked ones that need one that is not. */
export type BlockPreview = {
  block: string;
  held: ReadonlySet<number>;
  made: number;
  /** What the changes touched: the parts of a drawing by their ids, the lines of any other block by their numbers. */
  fresh: ReadonlySet<string | number>;
};

export type BlockProposal = {
  question: string;
  /** The part that was tapped when it was asked. */
  part: AskedPart | null;
  /** The block the changes were written for. */
  base: string;
  answer: string;
  /** What each change does, in the words beside its tick. */
  changes: { words: string }[];
  /** The block with the changes in `ticked`, or `null` when what is left cannot be drawn. */
  preview: (ticked: ReadonlySet<number>) => BlockPreview | null;
};

export type BlockAnswer = { ok: true; proposal: BlockProposal } | { ok: false; problems: string[] };

type AskRenderer = Pick<Renderer, "editFlow" | "render" | "proposalProblems">;

/** What is wrong with a block written as lines: what its own renderer says, and for a Mermaid diagram what Mermaid says. */
async function lineProblems(renderer: AskRenderer, name: string, base: string, block: string): Promise<string[]> {
  const found = [...renderer.render(block).diagnostics.map((problem) => problem.message), ...renderer.proposalProblems(block, base)];
  if (name === "mermaid" && found.length === 0) {
    const { lintMermaid } = await import("./rustTypes");
    const lint = await lintMermaid(blockBody(block));
    if (!lint.ok) found.push(lint.message);
  }
  return found;
}

/** Asks `question` about a block of the kind `name`, and about `part` of it when one was tapped. */
export async function askBlock(ask: Ask, renderer: AskRenderer, { name, source }: { name: string; source: string }, question: string, part: AskedPart | null, abandoned: () => boolean): Promise<BlockAnswer> {
  if (isAskedByLine(name)) {
    const check = (block: string) => lineProblems(renderer, name, source, block);
    const answer = await askLines(ask, { block: source, syntax: syntaxOf(name), check }, question, part && "line" in part ? part : null, abandoned);
    if (!answer.ok) return answer;
    const { proposal } = answer;
    const preview = (ticked: ReadonlySet<number>): BlockPreview | null => {
      const edited = tickedLines(proposal, ticked);
      const drawn = edited && (name === "mermaid" || renderer.render(edited.block).diagnostics.length <= renderer.render(source).diagnostics.length);
      return edited && drawn ? { block: edited.block, held: NONE_HELD, made: ticked.size, fresh: new Set(edited.fresh) } : null;
    };
    return { ok: true, proposal: { ...proposal, part, preview } };
  }
  const answer = await askFlow(ask, renderer, source, question, part && "kind" in part ? part : null, abandoned);
  if (!answer.ok) return answer;
  const { proposal } = answer;
  const preview = (ticked: ReadonlySet<number>): BlockPreview | null => {
    const made = previewProposal(renderer, proposal, ticked);
    return made && { block: made.edited.block, held: made.held, made: made.made, fresh: new Set(made.fresh) };
  };
  return { ok: true, proposal: { ...proposal, part, preview } };
}

const NONE_HELD: ReadonlySet<number> = new Set();
