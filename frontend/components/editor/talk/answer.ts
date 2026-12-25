import type { Node } from "@tiptap/pm/model";
import { adminAiCompose, adminCheckProposal, type AiComposeOut, type AiComposeReq, type AnswerBy } from "../../../lib/admin/client";
import { askBlock, numbersNotSaid, type AskedPart, type BlockProposal, type Eyes } from "../../../lib/editor/askBlock";
import { flowParts } from "../../../lib/editor/askFlow";
import { isPicture } from "../../../lib/editor/askKinds";
import { looksLikeBoxes } from "../../../lib/editor/askSvg";
import { asksQuestion } from "../../../lib/editor/asksQuestion";
import { aNoun, kindById, kindOf, nounOf } from "../../../lib/editor/blockKinds";
import { factsKept } from "../../../lib/editor/clarity";
import { codeFromAnswer, commentsOnlyWarning, convertInstruction } from "../../../lib/editor/codeActions";
import { verdictOf } from "../../../lib/editor/compose";
import { meaningDelta } from "../../../lib/editor/convert";
import { writeRecipe } from "../../../lib/editor/drawingRecipe";
import { isDrawing } from "../../../lib/editor/isDrawing";
import { kindAsked, namesAKind } from "../../../lib/editor/kindAsked";
import { quoted, strangeNumbers } from "../../../lib/editor/madeUp";
import { answerThatPasses, checkProposed, type Checking, type ProposalChecks } from "../../../lib/editor/proposalChecks";
import type { Renderer as MarkdownRenderer } from "../../../lib/editor/renderWasm";
import { parseJsonObject, type SeeingAsk } from "../../../lib/editor/repairLoop";
import { lintMermaid } from "../../../lib/editor/rustTypes";
import { parseVersions, SUGGEST_INSTRUCTION } from "../../../lib/editor/suggest";
import { type Answer, byAll, soFar, type Talk, textAt, type Version } from "../../../lib/editor/talk";
import { isCoded, isOfKind, offencesOf, writeKind } from "../../../lib/editor/writeKind";
import { tryToy } from "../../../lib/toy/trial";
import { pictureOf } from "../drawing/pictureOf";
import { blocksAround, markdownBetween } from "../draftMarkdown";
import type { AssistHandle, ItemAsked } from "../extensions/bridge";
import { sectionAround } from "../sectionAround";
import type { Task } from "./task";

/**
 * Asks about one item of the draft in the way its kind is best asked: a drawing, a chart or code by the changes to it, so that each can be
 * left out; running text, a table or a new block whole; a question in words. Everything comes back as whole versions of the item.
 */

/** What the asking needs of the editor. */
export type Desk = {
  renderer: MarkdownRenderer;
  parse: (markdown: string) => Node[];
  assist: AssistHandle;
  /** The whole draft and what the post is, which a block that is written new is told. */
  post: () => Pick<AiComposeReq, "document" | "meta">;
};

export type About = {
  doc: Node;
  from: number;
  to: number;
  talk: Talk;
  part: AskedPart | null;
  words: string | null;
  signal: AbortSignal;
  say: (step: string) => void;
};

/** What is asked about, with what is told of it to whoever picks the model. */
type Asking = About & { item: ItemAsked };

/** An answer that came back and cannot be used, in words for the author. */
export class Unusable extends Error {}

const CODE = "code";

/** How a block is asked about by its changes: by the name of its directive, or as code; `null` for any other. */
export function changedAs(parse: Desk["parse"], markdown: string): string | null {
  const [block, more] = parse(markdown);
  if (!block || more) return null;
  return block.type.name === "codeBlock" ? CODE : isDrawing(block) ? String(block.attrs.name) : null;
}

const plainVersion = (markdown: string): Version => ({ markdown, notes: [], lost: [] });

export async function answerTo(desk: Desk, about: About, task: Task): Promise<Answer> {
  const shown = textAt(about.talk, about.talk.at);
  const told: AnswerBy[] = [];
  const answer = { ...(await write(desk, about, task, shown, (by) => told.push(by))), by: byAll(told) };
  // One form for every version, so that the same text is the same version however it was written down.
  const versions = answer.versions.map((version) => ({ ...version, markdown: asDraft(desk, version.markdown) }));
  const isNew = (version: Version) => version.markdown !== shown;
  if (versions.length > 0 && !versions.some(isNew)) return { said: answer.said || "I would leave it as it is. Nothing was changed.", versions: [], by: answer.by };
  return { ...answer, versions };
}

function asDraft({ renderer, parse }: Desk, markdown: string): string {
  const blocks = parse(markdown);
  const top = blocks[0]?.type.schema.topNodeType;
  return top ? renderer.serialize(top.create(null, blocks)).trim() : markdown.trim();
}

function write(desk: Desk, on: About, task: Task, shown: string, told: ItemAsked["told"]): Promise<Answer> {
  const kind = shown ? kindOf(shown) : null;
  const other = task.to ? { to: task.to, bare: task.bare ?? false } : task.instruction || !shown ? null : kindAsked(task.asked, kind);
  const about: Asking = { ...on, item: { kind: other?.to ?? (shown ? (kind ?? "text") : null), told } };
  if (task.language) return inLanguage(desk, about, task.language, shown);
  if (task.three) return threeVersions(desk, about, task, shown);
  if (other) return asKind(desk, about, task, shown, other);
  const name = shown ? changedAs(desk.parse, shown) : null;
  if (name) return byChanges(desk, about, task, { name, source: shown });
  if (shown && !task.instruction && asksQuestion(task.asked)) return inWords(desk, about, task, shown);
  if (shown && desk.parse(shown)[0]?.type.name === "image") return aboutPicture(desk, about, task, shown);
  return whole(desk, about, task, shown);
}

// ── What a model is given ──

const QUOTED_CHARS = 300;
/** Tells the model that its answer takes the place of all the text, though the author pointed at `words` in it. */
function onlyThere(words: string): string {
  const said = words.length > QUOTED_CHARS ? `${words.slice(0, QUOTED_CHARS)}…` : words;
  return `This is about “${said}” in the text. Leave the rest as it is, and answer with the whole text, not only that part.`;
}

/** The author's line with what was said before it. */
const goingOn = ({ talk, words }: About, line: string, isWhole: boolean) => [soFar(talk), line, words && isWhole ? onlyThere(words) : words ? `This is about “${words.slice(0, QUOTED_CHARS)}” in the text.` : ""].filter(Boolean).join("\n");

const around = ({ renderer }: Desk, { doc, from, to }: About) => blocksAround(doc, renderer, from, to);
const aroundText = (desk: Desk, about: Asking) => Object.values(around(desk, about)).join("\n");

const CHECKING: Record<Checking, string> = { diagram: "Checking that the diagram can be read", demo: "Running it in the sandbox", toy: "Trying it the way a reader would" };

const checksOf = ({ renderer }: Desk, keptTo?: ProposalChecks["keptTo"]): ProposalChecks => ({ render: (text) => renderer.render(text).html, lint: lintMermaid, run: adminCheckProposal, tryToy, keptTo });

/** Numbers in a version that neither the author nor the text around it has. In code a number is seldom a claim. */
function madeUp(desk: Desk, about: Asking, line: string, markdown: string): string[] {
  if (isCoded(markdown)) return [];
  const strange = strangeNumbers(markdown, [about.talk.yours, textAt(about.talk, about.talk.at), line, aroundText(desk, about)].join("\n"));
  return strange.length > 0 ? [`${quoted(strange)} ${strange.length > 1 ? "are" : "is"} not in the text around it. Check it.`] : [];
}

/** Links, code and numbers the text had and the version has not; the author may still want them. */
function dropped(before: string, after: string): string[] {
  const check = factsKept(before, after);
  return check.kept ? [] : [`It leaves out ${quoted(check.lost)}.`];
}

const countOf = (text: string) => text.split(/\s+/).filter(Boolean).length;
/** What is said of a new version that came without words. How long it is says something about running text, and nothing about a drawing. */
const lengths = (before: string, after: string, isProse: boolean) => (!before ? "Here is a first version." : isProse ? `${countOf(before)} words are ${countOf(after)} now.` : "Here is another version.");

// ── The ways to ask ──

/** One answer of the composer; asked again, it goes without the kind. */
async function composed({ item, signal }: Asking, request: AiComposeReq, isAgain = false): Promise<AiComposeOut> {
  const answer = await adminAiCompose({ ...request, item: isAgain ? undefined : (item.kind ?? undefined) }, signal);
  if (answer.by) item.told(answer.by);
  return answer;
}

const NO_CHANGE = "Nothing was changed.";

async function inWords(desk: Desk, about: Asking, task: Task, shown: string): Promise<Answer> {
  const instruction = `${goingOn(about, task.asked, false)}\nAnswer the author in one to four plain sentences. Do not write the text again. Leave out what you are not sure of.`;
  return { said: await desk.assist.ask(instruction, shown, around(desk, about), about.signal, undefined, about.item), versions: [] };
}

/** Text, a table, a callout or something new, written whole and checked by the renderer. */
async function whole(desk: Desk, about: Asking, task: Task, shown: string, written?: { markdown: string; said: string; kind: string }): Promise<Answer> {
  const { renderer } = desk;
  const line = task.instruction ?? task.asked;
  // Running text needs no list of every block there is, unless the author speaks of one.
  const isText = shown !== "" && !task.instruction && desk.parse(shown).every((block) => TEXT.has(block.type.name)) && !namesAKind(line);
  const request: AiComposeReq = { instruction: goingOn(about, line, true), selection: shown, ...around(desk, about), ...desk.post(), say: true };
  const first: AiComposeReq = isText ? { ...request, document: "", instruction: `${request.instruction}\nAnswer with the whole text as it should be now, in Markdown.`, text_only: true } : request;

  const usable = (answer: { markdown: string; said?: string | null }) => {
    const refused = offencesOf(renderer, answer.markdown, shown);
    if (refused.length > 0) throw new Unusable(`The answer was not used: it would have added ${refused.join("; ")}.`);
    if (written && !isOfKind(answer.markdown, written.kind)) throw new Unusable(`The answer was not used: it was not ${aNoun(written.kind)}.`);
    return { markdown: answer.markdown.trim(), said: answer.said?.trim() ?? "" };
  };
  const keptTo = (answer: string) => verdictProblem(renderer, answer) ?? task.keptTo?.(shown, answer) ?? null;
  const { answer } = await answerThatPasses(
    usable(written ?? (await composed(about, first))),
    shown,
    checksOf(desk, keptTo),
    async (previous) => usable(await composed(about, { ...request, previous }, true)),
    (step) => about.say(CHECKING[step]),
  );

  const place = (text: string) => [markdownBetween(about.doc, renderer, 0, about.from), text, markdownBetween(about.doc, renderer, about.to, about.doc.content.size)].filter(Boolean).join("\n\n");
  const isProse = shown !== "" && !isCoded(shown) && !isCoded(answer.markdown);
  return {
    said: answer.said || (asDraft(desk, answer.markdown) === shown ? "" : lengths(shown, answer.markdown, isProse)),
    versions: [
      {
        markdown: answer.markdown,
        notes: [...(task.verify?.(answer.markdown) ?? []), ...renderer.accessIssues(place(answer.markdown), place(shown)).map(({ title, detail }) => `${title}. ${detail}`), ...(isProse && !task.keepsWords ? dropped(shown, answer.markdown) : []), ...madeUp(desk, about, line, answer.markdown)],
        lost: task.keepsWords && isProse ? meaningDelta(shown, answer.markdown).dropped : [],
      },
    ],
  };
}

const TEXT = new Set(["paragraph", "heading", "bulletList", "orderedList", "taskList", "blockquote"]);

const verdictProblem = (renderer: MarkdownRenderer, answer: string): string | null => {
  const verdict = verdictOf(renderer.render(answer).diagnostics);
  return verdict.kind === "verified" ? null : verdict.problems.join("; ");
};

/** The item as another kind of block. */
async function asKind(desk: Desk, about: Asking, task: Task, shown: string, { to, bare }: { to: string; bare: boolean }): Promise<Answer> {
  about.say(`Writing it as ${aNoun(to)}`);
  const question = task.instruction ?? task.asked;
  const request = { ...around(desk, about), ...desk.post(), text_only: true };
  let isAgain = false;
  const ask = async (instruction: string, selection: string) => {
    const answer = await composed(about, { ...request, instruction, selection }, isAgain);
    isAgain = true;
    return answer.markdown.trim();
  };
  const written = await writeKind(ask, desk.renderer, { source: shown, to, question, bare }, () => about.signal.aborted);
  if (!written.ok) throw new Unusable(`It could not be written as ${aNoun(to)}: ${written.problems[0]}`);
  const answer = await whole(desk, about, task, shown, { markdown: written.block, said: `Here it is as ${aNoun(to)}.`, kind: to });
  const missing = written.missing.length > 0 ? [`Not in the new one: ${quoted(written.missing)}.`] : [];
  return { ...answer, versions: answer.versions.map((version) => ({ ...version, notes: [...missing, ...version.notes] })) };
}

async function threeVersions(desk: Desk, about: Asking, task: Task, shown: string): Promise<Answer> {
  const name = changedAs(desk.parse, shown);
  const answer = await desk.assist.ask(goingOn(about, SUGGEST_INSTRUCTION, false), shown, around(desk, about), about.signal, undefined, about.item);
  const parsed = parseVersions(answer, shown);
  if (!parsed) throw new Unusable("The assistant did not give three versions. Nothing was changed.");
  const read = name === CODE ? parsed.map((version) => inFence(shown, codeFromAnswer(version))) : parsed;
  const versions = read.filter((version) => desk.renderer.proposalProblems(version, shown).length === 0 && verdictProblem(desk.renderer, version) === null);
  if (versions.length < 2) throw new Unusable("The versions would not fit in place of this. Nothing was changed.");
  return { said: `${versions.length === 3 ? "Three" : "Two"} ways to say it. Look at each, or mix their sentences.`, versions: versions.map((markdown) => ({ ...plainVersion(markdown), notes: [...(name ? [] : dropped(shown, markdown)), ...madeUp(desk, about, task.asked, markdown)] })) };
}

/** `code` between the fences `block` has; `language` is written on them in place of its own. */
function inFence(block: string, code: string, language?: string): string {
  const [opening] = block.split("\n", 1);
  const fence = /^`+|^~+/.exec(opening)?.[0] ?? "```";
  const longest = Math.max(fence.length, ...[...code.matchAll(/^\s*(`{3,})/gm)].map(([, ticks]) => ticks.length + 1));
  const ticks = fence[0].repeat(longest);
  return [`${ticks}${language ?? opening.slice(fence.length)}`, code, ticks].join("\n");
}

async function inLanguage(desk: Desk, about: Asking, language: string, shown: string): Promise<Answer> {
  about.say(`Writing it in ${language}`);
  const code = codeFromAnswer(await desk.assist.ask(goingOn(about, convertInstruction(language), false), shown, around(desk, about), about.signal, undefined, about.item));
  if (!code) throw new Unusable("The answer had no code in it. Nothing was changed.");
  return { said: `The same in ${language}. Read it before you keep it: it was not run.`, versions: [plainVersion(inFence(shown, code, language.toLowerCase()))] };
}

const PICTURE_TASK = `You help the author of an article with one of its pictures. You are given the picture's Markdown, its file name and the text around it. You do not see the picture itself, so say nothing about it that these do not say.
Answer with JSON only: {"answer": "", "alt": null, "caption": null}.
"alt" is the text for somebody who cannot see the picture: one sentence, or two or three when a description is asked for, without "image of". "caption" is one short line on what the reader should notice. Set only what the author asks for and leave the other null; "answer" says in one sentence what you did, or answers their question.`;

/** A picture has words of two kinds: the ones read out in its place and the ones under it. */
async function aboutPicture(desk: Desk, about: Asking, task: Task, shown: string): Promise<Answer> {
  const [picture, ...under] = desk.parse(shown);
  const reply = await desk.assist.ask(`${PICTURE_TASK}\n${goingOn(about, `The author asks: ${task.instruction ?? task.asked}`, false)}`, shown, around(desk, about), about.signal, undefined, about.item);
  const read = parseJsonObject(reply) as { answer?: unknown; alt?: unknown; caption?: unknown } | null;
  if (!read) throw new Unusable(`The answer could not be read. Ask again, or in other words. ${NO_CHANGE}`);
  const line = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim().replace(/\s+/g, " ") : null);
  const [alt, caption] = [line(read.alt), line(read.caption)];
  const said = line(read.answer) ?? "";
  if (!alt && !caption) return { said: said || `I would leave it as it is. ${NO_CHANGE}`, versions: [] };
  const top = picture.type.schema.topNodeType;
  const described = desk.renderer.serialize(top.create(null, [picture.type.create({ ...picture.attrs, ...(alt ? { alt } : {}) })])).trim();
  const below = caption ? `*${caption.replace(/^[*_]+|[*_]+$/g, "")}*` : under.length > 0 ? desk.renderer.serialize(top.create(null, under)).trim() : "";
  return { said, versions: [{ ...plainVersion([described, below].filter(Boolean).join("\n\n")), notes: ["It read the file name and the text around it, not the picture itself."] }] };
}

/** Why an answer was thrown away; how it should have been written is between the model and the check. */
const unusable = (problem: string, why: string) =>
  new Unusable(`${/JSON|neither words/.test(problem) ? "The answer could not be read. Ask again, or in other words." : `The answer ${why}: ${problem.replace(/^`:::[\w-]+`: /, "").replace(/`/g, "").replace(/\.$/, "")}.`} ${NO_CHANGE}`);

type Drawing = { name: string; source: string };

/** The part of the new drawing that has the name of the one tapped in the old. */
function samePart(renderer: MarkdownRenderer, block: string, part: AskedPart | null): AskedPart | null {
  const read = part && renderer.editFlow(block);
  return read && "ok" in read ? (flowParts(read.ok.spec, read.ok.drawn.wide.edges).find(({ name }) => name === part.name) ?? null) : null;
}

/** A drawing, a chart, code: the model answers with the changes, so each has a tick and the rest stays as it is. */
async function byChanges(desk: Desk, about: Asking, task: Task, drawing: Drawing): Promise<Answer> {
  const { renderer, assist } = desk;
  const { signal } = about;
  const nounFor = ({ name, source }: Drawing) => nounOf(kindOf(source) ?? name);
  const section = sectionAround(about.doc, renderer, about.from);
  // An answer that was not announced goes back with what the check found.
  let isAnnounced = true;
  const ask: SeeingAsk = (instruction, text, pictures) => {
    const item = isAnnounced ? about.item : { ...about.item, kind: null };
    if (!isAnnounced) about.say(`Putting right what the check of the ${nounFor(drawing)} found`);
    isAnnounced = false;
    return assist.ask(instruction, text, section, signal, pictures, item);
  };
  const say = (step: string) => {
    isAnnounced = true;
    about.say(step);
  };
  const eyes: Eyes = { picture: (block) => (assist.seesPictures ? pictureOf(block) : Promise.resolve(null)), section: section.section, say };

  const asked = async (on: Drawing, part: AskedPart | null, line: string): Promise<{ said: string; version: Version | null }> => {
    say(`Reading the ${nounFor(on)}${assist.hidesSection ? "" : " and the text around it"}`);
    const words = about.words ? `\nThis is about “${about.words.slice(0, QUOTED_CHARS)}” in it.` : "";
    const answer = await askBlock(ask, renderer, { ...on, before: soFar(about.talk) }, `${line}${words}`, part, () => signal.aborted, eyes);
    if (!answer.ok) throw unusable(answer.problems[0], answer.notAs ? `could not be used as ${aNoun(answer.notAs)}` : `does not fit this ${nounFor(on)}`);
    return { said: answer.proposal.answer, version: versionOf(on.name, answer.proposal, `${section.before}\n${section.after}`) };
  };

  if (task.recipe || (isPicture(drawing.name) && looksLikeBoxes(drawing.source) && !task.instruction)) {
    say("Writing down its boxes and arrows");
    const recipe = await writeRecipe(ask, renderer, drawing.source, () => signal.aborted);
    if (recipe.kind === "written") {
      const version = { ...plainVersion(recipe.block), notes: recipe.missing.length > 0 ? [`Not in the new one: ${quoted(recipe.missing)}.`] : [] };
      const said = "To change single boxes, a drawing needs its list of boxes and arrows. This one had none, so I wrote it down and drew it again.";
      if (task.recipe) return { said, versions: [version] };
      const next = await asked({ name: "flow", source: recipe.block }, samePart(renderer, recipe.block, about.part), task.asked);
      return next.version ? { said: `${said} ${next.said}`, versions: [version, next.version], look: 1 } : { said: `${said} ${next.said}`, versions: [version] };
    }
    if (task.recipe) {
      const why = recipe.kind === "failed" ? "Its boxes and arrows could not be written down." : `This is ${recipe.what}, not boxes and arrows.`;
      return { said: `${why} You can still tap a part of it and ask.`, versions: [] };
    }
  }

  const line = task.instruction ?? task.asked;
  let { said, version } = await asked(drawing, about.part, line);
  if (version && drawing.name === CODE) {
    const run = (markdown: string) => checkProposed(markdown, drawing.source, checksOf(desk), () => say(CHECKING.demo));
    let ran = await run(version.markdown);
    if (!ran.ok && ran.retryable) {
      ({ said, version } = await asked(drawing, about.part, `${line}\nYour last version did not pass when it was run: ${ran.why.slice(-1_500)}`));
      ran = version ? await run(version.markdown) : { ok: true, passed: [] };
    }
    if (!ran.ok) throw new Unusable(`It ${ran.retryable ? "did not pass when it was run" : "could not be run to check it"}, so it is not offered. ${ran.why}`);
    if (version && task.countedAs === "Add comments") {
      const inside = (block: string) => block.split("\n").slice(1, -1).join("\n");
      const warning = commentsOnlyWarning(inside(drawing.source), inside(version.markdown), /^`+(\w+)/.exec(drawing.source)?.[1] ?? null);
      if (warning) version = { ...version, notes: [...version.notes, warning] };
    }
  }
  return { said, versions: version ? [version] : [] };
}

/** A proposal with all its changes made, or `null` when it is words alone. */
function versionOf(name: string, proposal: BlockProposal, text: string): Version | null {
  const all = new Set(proposal.changes.keys());
  const made = all.size > 0 ? proposal.preview(all) : null;
  if (!made) return null;
  const notSaid = numbersNotSaid(name, proposal, text);
  const { becomes, kept, compared } = proposal;
  if (becomes || !kept) {
    const strange = notSaid[0] ?? [];
    const notes = [...(becomes && becomes.missing.length > 0 ? [`Not in the new one: ${quoted(becomes.missing)}.`] : []), ...(strange.length > 0 ? [`${quoted(strange)} ${strange.length > 1 ? "are" : "is"} not in the text around it. Check it.`] : [])];
    return { ...plainVersion(made.block), notes };
  }
  return { ...plainVersion(made.block), ticks: { ...kept, on: [...all], notSaid }, compared };
}

/** What a block of this Markdown is called on its box: "Paragraph", "Chart", "Three blocks". */
export function nameOfItem(parse: Desk["parse"], markdown: string, describe: (block: Node) => string): string {
  const blocks = markdown ? parse(markdown) : [];
  if (blocks.length === 0) return "Something new";
  return blocks.length === 1 ? (kindById(kindOf(markdown) ?? "")?.label ?? describe(blocks[0])) : `${blocks.length} blocks`;
}
