import { askFlow, previewProposal, type FlowPart } from "./askFlow";
import { askForChanges, type Edits, type NumberedPart } from "./askChanges";
import { isPicture, syntaxOf } from "./askKinds";
import { aNoun, kindOf, nameOfKind, nounOf } from "./blockKinds";
import { blockBody, lineEdits } from "./askLines";
import type { FlowEdit, Renderer } from "./renderWasm";
import { steppedEdits } from "./askStepped";
import { READABLE_PX, svgEdits, wordsOnPhone } from "./askSvg";
import { CLEARER, clearerTask, compareFigures, isAhead, noLonger, overwritten, pointsOf, secondTask, unfinished, seen, type Comparison } from "./clearer";
import { kindAsked, type KindAsked } from "./kindAsked";
import { strangeNumbers } from "./madeUp";
import { CHANGES_NOTHING, parseJsonObject, type Ask, type SeeingAsk } from "./repairLoop";
import { pickKind, writeKind, type KindRenderer } from "./writeKind";

/**
 * One way to ask about any visual block, whatever it is written as (AGENT-PLAN 70.3): a drawing changes by edits to its recipe, every other
 * kind by changes to its lines, or for a picture to its elements. Both come back as words with a tick each, and as the block with some of the ticks on.
 * A question that asks for another kind of block gets the whole block as that (`writeKind`).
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
  /** The same changes as plain data; left out when the answer is another kind of block. */
  kept?: KeptChanges;
  /** Set when the answer is another kind of block, whole: its id, and the words of the old one it lacks. There is one change then. */
  becomes?: { kind: string; missing: string[] };
  /** How the block with every change made does beside the author's own; left out when nobody compared them. */
  compared?: Comparison;
};

/** What a proposal is made of, as plain data: what is ticked can be drawn again from it on another day. */
export type KeptChanges = { name: string; base: string; changes: { words: string; edit: unknown }[]; about?: FlowEdit | null; /** The changes are to the list a step-by-step drawing was drawn from, and not to its elements. */ toList?: boolean };

/** What the asking needs from the page. */
export type Eyes = {
  /** A base64 PNG of a block as a reader sees it, or `null` when there is none or the model reads no pictures. */
  picture: (block: string) => Promise<string | null>;
  /** The text of the section the block stands in. */
  section: string;
  /** Says what is being done now. */
  say: (now: string) => void;
};

/**
 * For each change, the numbers it puts into the block that `text`, the block and the question do not have. In code and in the source of a
 * picture a number is a place or a size and not a claim, so nothing is said about those.
 */
export function numbersNotSaid(name: string, proposal: BlockProposal, text: string): string[][] {
  const kind = proposal.becomes?.kind ?? name;
  if (kind === "code" || kind === "codebase" || kind === "toy" || isPicture(kind)) return proposal.changes.map(() => []);
  const said = [proposal.base, proposal.question, text].join("\n");
  // A change can need the one before it, so each is seen as what it adds to them.
  const blocks = [proposal.base, ...proposal.changes.map((_, at) => proposal.preview(new Set(Array.from({ length: at + 1 }, (_, index) => index)))?.block ?? null)];
  return proposal.changes.map((_, at) => {
    const before = new Set((blocks[at] ?? proposal.base).split("\n"));
    const added = (blocks[at + 1] ?? "").split("\n").filter((line) => !before.has(line));
    return strangeNumbers(added.join("\n"), said);
  });
}

export type BlockAnswer = { ok: true; proposal: BlockProposal } | { ok: false; problems: string[]; /** The author wants another kind of block, which changes do not make. */ anotherKind?: boolean; /** The other kind it could not be written as. */ notAs?: string };

type AskRenderer = KindRenderer & Pick<Renderer, "readStepped">;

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

/** The ways to write an edit of a block that is not a flow have nothing in common but their shape, which is all that is used here. */
function editsOf(renderer: EditRenderer, name: string, source: string, isListed: boolean): { edits: Edits<unknown>; toList: boolean } {
  const list = isListed && isPicture(name) ? renderer.readStepped(source) : null;
  const edits = list ? steppedEdits(renderer, list) : isPicture(name) ? svgEdits(source) : lineEdits(source, syntaxOf(name));
  return { edits: edits as Edits<unknown>, toList: list !== null };
}

type EditRenderer = Pick<AskRenderer, "readStepped" | "compileStepped">;

/** The block with the changes in `ticked`, or `null` when they do not go together or leave more wrong with it than there was. */
export function previewChanges(renderer: Pick<AskRenderer, "render" | "editFlow"> & EditRenderer, { name, base, changes, about = null, toList = false }: KeptChanges, ticked: ReadonlySet<number>): BlockPreview | null {
  if (name === "flow") {
    const made = previewProposal(renderer, { question: "", base, answer: "", changes: changes.map(({ words, edit }) => ({ words, edit: edit as FlowEdit })), about }, ticked);
    return made && { block: made.edited.block, held: made.held, made: made.made, fresh: new Set(made.fresh) };
  }
  const edited = editsOf(renderer, name, base, toList).edits.apply(changes.filter((_, index) => ticked.has(index)).map(({ words, edit }) => ({ words, edits: edit as unknown[] })));
  if ("error" in edited) return null;
  const wrong = (block: string) => renderer.render(block).diagnostics.length;
  return wrong(edited.ok.block) > wrong(base) ? null : { block: edited.ok.block, held: NONE_HELD, made: ticked.size, fresh: new Set(edited.ok.fresh) };
}

type Asked = { name: string; source: string; /** What was said about it before, for the model to go on from. */ before?: string };

/** Has the model answer `task` about a block, and about `part` of it when one was tapped. */
async function propose(ask: Ask, renderer: AskRenderer, { name, source }: Asked, task: string, part: AskedPart | null, abandoned: () => boolean, mayTurn: boolean): Promise<BlockAnswer> {
  const drawn = (proposal: { question: string; answer: string }, kept: KeptChanges): BlockAnswer => ({
    ok: true,
    proposal: { question: proposal.question, answer: proposal.answer, part, base: source, changes: kept.changes, kept, preview: (ticked) => previewChanges(renderer, kept, ticked) },
  });
  if (name !== "flow") {
    const { edits: how, toList } = editsOf(renderer, name, source, true);
    const answer = await askForChanges(ask, source, how, (block) => blockProblems(renderer, name, source, block), task, part && "line" in part ? part : null, abandoned, mayTurn);
    return answer.ok ? drawn(answer.proposal, { name, base: source, changes: answer.proposal.changes.map(({ words, edits }) => ({ words, edit: edits })), ...(toList && { toList }) }) : answer;
  }
  const answer = await askFlow(ask, renderer, source, task, part && "kind" in part ? part : null, abandoned, mayTurn);
  return answer.ok ? drawn(answer.proposal, { name, base: source, changes: answer.proposal.changes, about: answer.proposal.about }) : answer;
}

/** The block as another kind, whole: one change, which is taken or not. */
async function turned(ask: Ask, renderer: AskRenderer, source: string, question: string, { to, bare }: KindAsked, abandoned: () => boolean, say: Eyes["say"]): Promise<BlockAnswer> {
  say(`Writing it as ${aNoun(to)}`);
  const written = await writeKind(ask, renderer, { source, to, question, bare }, abandoned);
  if (!written.ok) return { ...written, notAs: to };
  const { block, missing } = written;
  return {
    ok: true,
    proposal: {
      question,
      part: null,
      base: source,
      answer: `Here it is as ${aNoun(to)}.`,
      changes: [{ words: nameOfKind(to) }],
      becomes: { kind: to, missing },
      preview: (ticked) => (ticked.has(0) ? { block, held: NONE_HELD, made: 1, fresh: NONE_HELD } : null),
    },
  };
}

/** What the site itself can say about a figure as it is. */
async function factsOf(renderer: AskRenderer, { name, source }: Asked): Promise<string[]> {
  // The renderer lays a flow out, so what is wrong with where its words stand is not the model's to put right.
  if (name === "flow") return [];
  const small = isPicture(name) ? wordsOnPhone(source) : null;
  return [...(await blockProblems(renderer, name, source, source)), ...(small !== null && small < READABLE_PX ? [`its smallest words are ${Math.round(small)} px on a phone`] : [])];
}

const everyChange = ({ changes }: BlockProposal): ReadonlySet<number> => new Set(changes.keys());

/**
 * Asks `question` about a block of the kind `name`, and about `part` of it when one was tapped. What the model proposes is held against the
 * block as it is; one that does not help a reader goes back to it once, with what the comparison said.
 */
export async function askBlock(ask: SeeingAsk, renderer: AskRenderer, asked: Asked, question: string, part: AskedPart | null, abandoned: () => boolean, eyes: Eyes): Promise<BlockAnswer> {
  const kind = kindOf(asked.source);
  const noun = nounOf(kind ?? asked.name);
  const wantsClearer = question === CLEARER;
  const other = wantsClearer ? null : kindAsked(question, kind);
  if (other) return turned(ask, renderer, asked.source, question, other, abandoned, eyes.say);
  const mine = await eyes.picture(asked.source);
  const points = wantsClearer ? await pointsOf(ask, noun, eyes.section) : [];
  if (wantsClearer) eyes.say(`Looking for what the ${noun} does not show yet`);
  const task = wantsClearer ? clearerTask(noun, points, await factsOf(renderer, asked)) : [asked.before, question].filter(Boolean).join("\n");
  let unshown = points;
  const looking: Ask = async (instruction, text) => {
    const reply = await ask(instruction, text, mine ? [mine] : undefined);
    const { shown } = (parseJsonObject(reply) ?? {}) as { shown?: unknown };
    unshown = Array.isArray(shown) ? points.filter((_, index) => !shown.map(Number).includes(index + 1)) : [...points];
    return reply;
  };
  let mayTurn = !wantsClearer;
  const proposed = async (what: string): Promise<BlockAnswer> => {
    const answer = await propose(looking, renderer, asked, mine ? seen(noun, what) : what, part, abandoned, mayTurn);
    if (!answer.ok && answer.problems[0] === CHANGES_NOTHING) {
      return { ok: true, proposal: { question, part, base: asked.source, answer: `Everything it proposed is in this ${noun} already. I would leave it as it is.`, changes: [], preview: () => null } };
    }
    return answer.ok ? { ok: true, proposal: { ...answer.proposal, question } } : answer;
  };
  /** What a reader who sees both would say, or `null` when that is not known. */
  const compared = async (proposal: BlockProposal): Promise<Comparison | null> => {
    const changed = proposal.preview(everyChange(proposal))?.block;
    if (changed === undefined || abandoned()) return null;
    eyes.say(`Comparing it with the ${noun} you have`);
    const goal = wantsClearer ? `make the ${noun} show more of what the text around it is about` : question;
    const found = await compareFigures(ask, goal, { points, unshown }, { block: asked.source, picture: mine }, { block: changed, picture: mine && (await eyes.picture(changed)) }, Math.random() < 0.5);
    if (!found || !wantsClearer || isPicture(asked.name)) return found;
    return { ...found, wrong: [...overwritten(asked.source, changed).slice(0, 3).map((label) => noLonger(`“${label}”`)), ...found.wrong] };
  };

  /** An answer that names what is not shown and changes nothing is asked for once more. */
  const answered = async (what: string): Promise<BlockAnswer> => {
    const answer = await proposed(what);
    return answer.ok && answer.proposal.changes.length === 0 && unshown.length > 0 && !abandoned() ? proposed(unfinished(what, unshown)) : answer;
  };

  let first = await answered(task);
  if (!first.ok && first.anotherKind) {
    const to = await pickKind(ask, asked.source, question);
    if (to) return turned(ask, renderer, asked.source, question, { to, bare: false }, abandoned, eyes.say);
    mayTurn = false;
    first = await answered(task);
  } else mayTurn = false;
  // Code is read, not looked at, and what makes it better is not what makes a figure better.
  if (!first.ok || first.proposal.changes.length === 0 || asked.name === "code") return first;
  const beside = await compared(first.proposal);
  if (!beside) return first;
  let best = { proposal: first.proposal, compared: beside };
  const isEnough = ({ verdict, wrong, missing }: Comparison) => wrong.length === 0 && missing.length === 0 && (wantsClearer ? verdict === "better" : verdict !== "worse");
  if (!isEnough(beside) && !abandoned()) {
    eyes.say(beside.verdict === "better" ? "Better. Trying to show the rest of it too" : "It was no clearer. Trying another way");
    const second = await answered(secondTask(task, first.proposal.changes.map(({ words }) => words), beside));
    const again = second.ok && second.proposal.changes.length > 0 ? await compared(second.proposal) : null;
    if (second.ok && again && isAhead(again, best.compared)) best = { proposal: second.proposal, compared: again };
  }
  if (wantsClearer && best.compared.verdict !== "better") {
    const tried = `I tried a change and compared it with yours, and it was no clearer. ${best.compared.why}`.trim();
    return { ok: true, proposal: { ...best.proposal, changes: [], answer: `${tried} I would leave this ${noun} as it is.` } };
  }
  return { ok: true, proposal: { ...best.proposal, compared: best.compared } };
}

const NONE_HELD: ReadonlySet<number> = new Set();
