import { parseJsonObject, type SeeingAsk } from "./repairLoop";

/**
 * What makes a change to a figure worth showing (AGENT-PLAN 70.5): the model is told what a figure is for before it changes one, and what
 * it proposes is held against the figure the author has, both seen as a reader sees them. A change that tells the reader no more is not
 * offered as an improvement.
 */

/** Asks for whatever helps the reader most, rather than for a change the author already has in mind. */
export const CLEARER = "Make it clearer";

const MOST_POINTS = 6;

/**
 * What the text around a figure tells a reader that a figure of its kind could show, in order. Asked without showing the figure: a model
 * that has seen it finds in the text what the figure already says. Empty when the answer cannot be read.
 */
export async function pointsOf(ask: SeeingAsk, noun: string, section: string): Promise<string[]> {
  const task = `The material is one section of an article, with a ${noun} in it that you are not shown. What stands around the material is for context.
Write down what this section wants its reader to understand that a ${noun} could show: what the parts are, what happens in which order, what happens when it goes wrong, what runs at the same time, which number is large beside which. Three to ${MOST_POINTS} points in the order of the text, each one short sentence in the text's own words and with its numbers. Leave out opinions, history, what a figure cannot show, and everything that is not in the material.
Answer with JSON only: {"points": ["…"]}`;
  const answer = parseJsonObject(await ask(task, section)) as { points?: unknown } | null;
  return (Array.isArray(answer?.points) ? answer.points : []).filter((point: unknown): point is string => typeof point === "string" && point.trim() !== "").map((point) => point.trim().slice(0, SENTENCE)).slice(0, MOST_POINTS);
}

const numbered = (points: readonly string[]) => points.map((point, index) => `${index + 1}. ${point}`).join("\n");

/** Put after a task when the answer named points the figure does not show and yet changed nothing. */
export const unfinished = (task: string, unshown: readonly string[]): string => `${task}
You were asked this before, said that these are not shown, and changed nothing: ${unshown.join(" ")}
Propose the changes that show them.`;

/** The task behind "Make it clearer". `points` is what the text tells, and `facts` what the site's own checks say of the figure as it is. */
export const clearerTask = (noun: string, points: readonly string[], facts: readonly string[]): string => `make this ${noun} tell its reader more of what the text needs it to, or leave it alone.
${points.length > 0 ? `This is what the text around it tells a reader:\n${numbered(points)}\nStart the JSON with "shown", before "answer": the numbers of the points a reader can see in the ${noun} as it is, without the text, as in {"shown": [1], "answer": "", "changes": []}. A point is shown only when all of it is.\n` : ""}Then go through the ${noun} in this order:
1. something in it that the text contradicts: put it right;
2. a point that is not shown: every one of them gets a change that shows it, in the text's own words;
3. a part the text never mentions, or the same thing shown twice.
At most three changes; what belongs to one point is one change. Before you write one, look at where it goes: a new part stands in its own place, in the row, at the time and beside the parts the text puts it with. What the ${noun} shows already stays in it unless the text contradicts it: add beside it, never in its place. Never add what the text does not speak of, and do not recolour, restyle or reword what is already clear.
Write in "answer" one plain sentence that says what a reader could not get from it before, without the numbers of the points. If every point is shown already, change nothing: leave "changes" empty and say in "answer" what it already shows.${facts.length > 0 ? `\nThe site's checks say this about it now: ${facts.join("; ")}.` : ""}`;

/** Put before a task when the picture of the figure goes with it. */
export const seen = (noun: string, task: string): string => `${task}\nThe picture is the ${noun} as a reader sees it now. Look at it as well as at how it is written.`;

export type Comparison = {
  /** How the changed figure does beside the author's own. */
  verdict: "better" | "same" | "worse";
  why: string;
  /** What a reader would trip over in the changed one. */
  wrong: string[];
  /** The points of the text the changed one shows and the author's does not, and the ones it still leaves to the text. */
  gained: string[];
  missing: string[];
};

const compareTask = (question: string, points: readonly string[], arePictures: boolean) => `Two versions of one figure from an article are given, V1 and V2, each as it is written${arePictures ? ". The two pictures show them as a reader sees them: the first is V1, the second is V2" : ""}. The text around the figure is given for context: it is what the figure has to make clear.
${points.length > 0 ? `What the text tells its reader:\n${numbered(points)}\nFor each version, find the points a reader could get from that version alone. A point is shown only when all of it is there and drawn right: what the text says happens together stands at the same time in the drawing, and what is done to one thing is drawn on that thing. Say for each point which part shows it; a point you can name no part for is not shown.` : `The author asked for this: ${question}\nSay which version gives a reader of that text more of what the author asked for.`}
Look for what one says that the text contradicts or never mentions; for a part in the wrong place, such as one thing drawn in the row of another, or two things one after the other that the text says happen together; and for words that are cut off, too small or on top of others, crowding, and arrows that point the wrong way. More parts, more colour and more words are not better by themselves.
Answer with JSON only: {${points.length > 0 ? '"V1 shows": [{"point": 1, "by": "the part that shows it"}], "V2 shows": [{"point": 1, "by": "the part that shows it"}]' : '"V1 shows": "what a reader learns from V1", "V2 shows": "what a reader learns from V2"'}, "better": "V1", "why": "one plain sentence under 160 characters that says what the better one tells a reader that the other does not", "wrong": [{"in": "V2", "what": "one sentence naming the part"}], "dropped": [{"in": "V2", "what": "the part of V1 that V2 has no longer, in a few words"}]}
"better" is "V1", "V2" or "same". "wrong" lists only what would mislead or stop a reader, in either version, and is usually empty. "dropped" lists what a reader learns from one version and no longer from the other; leave out what the text contradicts and what the other says in other words. In "why" and "what" call the two V1 and V2.`;

const MOST_WRONG = 3;
const SENTENCE = 240;

/** V1 and V2 as the author knows them. */
const named = (words: string, isNewFirst: boolean) =>
  words
    .replace(/\b(?:[Vv]ersion\s+)?V([12])\b/g, (_, number: string) => ((number === "1") === isNewFirst ? "the new one" : "yours"))
    .trim()
    .replace(/^(the new one|yours)/, (first) => first[0].toUpperCase() + first.slice(1))
    .slice(0, SENTENCE);

/**
 * Has the model hold two versions of a figure against the text, without being told which is new: a model that knows prefers what it just
 * made. With `points` it says which of them each version shows, and that is counted here; only one of `unshown`, which the author's own was
 * found not to show before there was anything to compare it with, counts as gained. `isNewFirst` is the caller's coin. `null` when
 * the answer cannot be read, which says nothing about either.
 */
export async function compareFigures(ask: SeeingAsk, question: string, { points, unshown }: { points: readonly string[]; unshown: readonly string[] }, mine: { block: string; picture: string | null }, changed: { block: string; picture: string | null }, isNewFirst: boolean): Promise<Comparison | null> {
  const [first, second] = isNewFirst ? [changed, mine] : [mine, changed];
  const pictures = first.picture && second.picture ? [first.picture, second.picture] : [];
  const answer = parseJsonObject(await ask(compareTask(question, points, pictures.length > 0), `V1:\n${first.block}\n\nV2:\n${second.block}`, pictures)) as Record<string, unknown> | null;
  if (!answer || (answer.better !== "V1" && answer.better !== "V2" && answer.better !== "same")) return null;
  const [itsName, myName] = isNewFirst ? ["V1", "V2"] : ["V2", "V1"];
  const partsNamed = (list: unknown) =>
    (Array.isArray(list) ? list : []).filter((one: unknown): one is { in: string; what: string } => {
      const { in: where, what } = (one ?? {}) as { in?: unknown; what?: unknown };
      return (where === itsName || where === myName) && typeof what === "string" && what.trim() !== "";
    });
  const found = partsNamed(answer.wrong);
  // What the author asked for by name may well take something away.
  const dropped = points.length === 0 ? [] : partsNamed(answer.dropped).filter((one) => one.in === itsName);
  const shows = (version: string) => new Set(Array.isArray(answer[`${version} shows`]) ? (answer[`${version} shows`] as { point?: unknown }[]).map((shown) => Number(shown?.point)) : []);
  const [inNew, inMine] = [shows(itsName), shows(myName)];
  const only = (these: ReadonlySet<number>, those: ReadonlySet<number>) => points.filter((_, index) => these.has(index + 1) && !those.has(index + 1));
  const [gained, lost] = [only(inNew, inMine).filter((point) => unshown.includes(point)), only(inMine, inNew)];
  const said = answer.better === "same" ? "same" : answer.better === itsName ? "better" : "worse";
  // A model finds a reason to prefer one of two that tell the same. It counts only when the author's own had something wrong with it.
  const isRepair = found.some((wrong) => wrong.in === myName);
  const isTaste = points.length > 0 && gained.length === 0 && lost.length === 0 && said === "better" && !isRepair;
  return {
    verdict: isTaste ? "same" : said,
    why: isTaste ? "Both tell a reader the same." : typeof answer.why === "string" ? named(answer.why, isNewFirst) : "",
    wrong: [...found.filter((wrong) => wrong.in === itsName).map(({ what }) => named(what, isNewFirst)), ...dropped.map(({ what }) => noLonger(named(what, isNewFirst)))].slice(0, MOST_WRONG),
    gained,
    missing: points.filter((_, index) => !inNew.has(index + 1)),
  };
}

/** Said of a part the author's figure has and the changed one does not. */
export const noLonger = (part: string): string => `It no longer shows ${part.replace(/\.$/, "")}.`;

const wordsIn = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * What a block written as lines says after a `:` or a `|` and `changed` has no word of any more, as when an answer writes the new lines over
 * the old ones. A model that compares the two likes what is new and does not miss what went.
 */
export function overwritten(block: string, changed: string): string[] {
  const kept = new Set(changed.split("\n").map((line) => line.trim()));
  const words = new Set(wordsIn(changed));
  return block
    .split("\n")
    .filter((line) => !kept.has(line.trim()))
    .map((line) => (/[:|]([^:|]+)$/.exec(line.trim())?.[1] ?? "").trim())
    .filter((label) => /\p{L}{3}/u.test(label) && !wordsIn(label).some((word) => words.has(word)));
}

const RANK = { better: 2, same: 1, worse: 0 };
/** Something wrong costs more than a point brings: a reader forgives what is left out before what misleads. */
const worth = ({ verdict, gained, wrong }: Comparison) => RANK[verdict] * 10 + gained.length - 3 * wrong.length;
/** Whether `one` did better beside the author's figure than `other`. */
export const isAhead = (one: Comparison, other: Comparison): boolean => worth(one) > worth(other);

/** What goes back to the model when what it proposed does not hold up beside the author's figure, or leaves some of the text out. */
export const secondTask = (task: string, tried: readonly string[], { why, wrong, verdict, missing }: Comparison): string => `${task}
You proposed this before: ${tried.join("; ").slice(0, 600)}.
${verdict === "better" ? "A reader who saw both, side by side, was helped by it." : `A reader who saw both, side by side, was not helped: ${why.slice(0, 300)}`}${wrong.length > 0 ? ` This was wrong with it: ${wrong.join(" ").slice(0, 500)}` : ""}${missing.length > 0 ? ` It still does not show: ${missing.join(" ").slice(0, 600)}` : ""}
Propose again, from the figure as it was: ${verdict === "better" ? "the same with that put right and added" : "other changes, which do help that reader"}. If there are none, leave "changes" empty and say so in "answer".`;
