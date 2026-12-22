import { askFlow, previewProposal, type FlowPart } from "./askFlow";
import { askForChanges, type Edits, type NumberedPart, type Proposal } from "./askChanges";
import { isPicture, syntaxOf } from "./askKinds";
import { blockBody, lineEdits } from "./askLines";
import { svgEdits } from "./askSvg";
import { strangeNumbers } from "./madeUp";
import type { Ask } from "./repairLoop";
import type { Renderer } from "./renderWasm";

/**
 * One way to ask about any visual block, whatever it is written as (AGENT-PLAN 70.3): a drawing changes by edits to its recipe, every other
 * kind by changes to its lines, or for a picture to its elements. Both come back as words with a tick each, and as the block with some of the ticks on.
 */

export type AskedPart = FlowPart | NumberedPart;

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

/**
 * For each change, the numbers it puts into the block that `text`, the block and the question do not have. In code and in the source of a
 * picture a number is a place or a size and not a claim, so nothing is said about those.
 */
export function numbersNotSaid(name: string, proposal: BlockProposal, text: string): string[][] {
  if (name === "code" || isPicture(name)) return proposal.changes.map(() => []);
  const said = [proposal.base, proposal.question, text].join("\n");
  // A change can need the one before it, so each is seen as what it adds to them.
  const blocks = [proposal.base, ...proposal.changes.map((_, at) => proposal.preview(new Set(Array.from({ length: at + 1 }, (_, index) => index)))?.block ?? null)];
  return proposal.changes.map((_, at) => {
    const before = new Set((blocks[at] ?? proposal.base).split("\n"));
    const added = (blocks[at + 1] ?? "").split("\n").filter((line) => !before.has(line));
    return strangeNumbers(added.join("\n"), said);
  });
}

export type BlockAnswer = { ok: true; proposal: BlockProposal } | { ok: false; problems: string[] };

type AskRenderer = Pick<Renderer, "editFlow" | "render" | "proposalProblems">;

/** What is wrong with a block: what the site's renderer says, words that run into each other in a drawing, and for a Mermaid diagram what Mermaid says. */
async function blockProblems(renderer: AskRenderer, name: string, base: string, block: string): Promise<string[]> {
  const found = [...renderer.render(block).diagnostics.map((problem) => problem.message), ...renderer.proposalProblems(block, base)];
  if (name === "mermaid" && found.length === 0) {
    const { lintMermaid } = await import("./rustTypes");
    const lint = await lintMermaid(blockBody(block));
    if (!lint.ok) found.push(lint.message);
  }
  const opening = (markdown: string) => markdown.split("\n", 1)[0];
  if (name === "code" && opening(block) !== opening(base)) found.push("line 1 opens the code and stays as it is");
  return found;
}

/** The block with the changes in `ticked`, or `null` when they do not go together or leave more wrong with it than there was. */
function previewOf<Edit>(renderer: AskRenderer, edits: Edits<Edit>, proposal: Proposal<Edit>, ticked: ReadonlySet<number>): BlockPreview | null {
  const edited = edits.apply(proposal.changes.filter((_, index) => ticked.has(index)));
  if ("error" in edited) return null;
  const wrong = (block: string) => renderer.render(block).diagnostics.length;
  return wrong(edited.ok.block) > wrong(proposal.base) ? null : { block: edited.ok.block, held: NONE_HELD, made: ticked.size, fresh: new Set(edited.ok.fresh) };
}

/** Asks `question` about a block of the kind `name`, and about `part` of it when one was tapped. */
export async function askBlock(ask: Ask, renderer: AskRenderer, { name, source }: { name: string; source: string }, question: string, part: AskedPart | null, abandoned: () => boolean): Promise<BlockAnswer> {
  if (name !== "flow") {
    // The two ways to write an edit have nothing in common but their shape, which is all that is used from here on.
    const edits = (isPicture(name) ? svgEdits(source) : lineEdits(source, syntaxOf(name))) as Edits<unknown>;
    const answer = await askForChanges(ask, source, edits, (block) => blockProblems(renderer, name, source, block), question, part && "line" in part ? part : null, abandoned);
    return answer.ok ? { ok: true, proposal: { ...answer.proposal, part, preview: (ticked) => previewOf(renderer, edits, answer.proposal, ticked) } } : answer;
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
