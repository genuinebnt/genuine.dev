import { parseJsonObject, type SeeingAsk } from "./repairLoop";

/**
 * What makes a change to a figure worth showing (AGENT-PLAN 70.5): the model is told what a figure is for before it changes one, and what
 * it proposes is held against the figure the author has, both seen as a reader sees them. A change that tells the reader no more is not
 * offered as an improvement.
 */

/** Asks for whatever helps the reader most, rather than for a change the author already has in mind. */
export const CLEARER = "Make it clearer";

/** The task behind "Make it clearer". `facts` is what the site's own checks say of the figure as it is. */
export const clearerTask = (noun: string, facts: readonly string[]): string => `make this ${noun} tell its reader more of what the text needs it to, or leave it alone.
First decide what the text around it wants a reader to take from the ${noun}. Then find what keeps the ${noun} from showing that, looking in this order:
1. something in it that the text contradicts;
2. the point itself, or a case the text spends words on, that it does not show;
3. an arrow or a part with no words, or with words that are not the text's own name for it;
4. a part the text never mentions, or the same thing shown twice;
5. an order that matters and cannot be seen.
Change only what matters most, in at most three changes. Never add what the text does not speak of, and do not recolour, restyle or reword what is already clear.
Write in "answer" one plain sentence that says what a reader could not get from it before. If the ${noun} already makes the text's point, change nothing: leave "changes" empty and say in "answer" what it already shows.${facts.length > 0 ? `\nThe site's checks say this about it now: ${facts.join("; ")}.` : ""}`;

/** Put before a task when the picture of the figure goes with it. */
export const seen = (noun: string, task: string): string => `${task}\nThe picture is the ${noun} as a reader sees it now. Look at it as well as at how it is written.`;

export type Comparison = {
  /** How the changed figure does beside the author's own. */
  verdict: "better" | "same" | "worse";
  why: string;
  /** What a reader would trip over in the changed one. */
  wrong: string[];
};

const compareTask = (question: string, arePictures: boolean) => `Two versions of one figure from an article are given, V1 and V2, each as it is written${arePictures ? ". The two pictures show them as a reader sees them: the first is V1, the second is V2" : ""}. The text around the figure is given for context: it is what the figure has to make clear.
The author asked for this: ${question}
Say which version gives a reader of that text more of what the author asked for. Look for what the text says that one shows and the other does not; for what one says that the text contradicts or never mentions; and for words that are cut off, too small or on top of others, crowding, and arrows that point the wrong way. More parts, more colour and more words are not better by themselves.
Answer with JSON only: {"V1 shows": "what a reader learns from V1", "V2 shows": "what a reader learns from V2", "better": "V1", "why": "one plain sentence under 160 characters that says what the better one tells a reader that the other does not", "wrong": [{"in": "V2", "what": "one sentence naming the part"}]}
"better" is "V1", "V2" or "same". "wrong" lists only what would mislead or stop a reader, in either version, and is usually empty. In "why" and "what" call the two V1 and V2.`;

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
 * made. `isNewFirst` is the caller's coin. `null` when the answer cannot be read, which says nothing about either.
 */
export async function compareFigures(ask: SeeingAsk, question: string, mine: { block: string; picture: string | null }, changed: { block: string; picture: string | null }, isNewFirst: boolean): Promise<Comparison | null> {
  const [first, second] = isNewFirst ? [changed, mine] : [mine, changed];
  const pictures = first.picture && second.picture ? [first.picture, second.picture] : [];
  const answer = parseJsonObject(await ask(compareTask(question, pictures.length > 0), `V1:\n${first.block}\n\nV2:\n${second.block}`, pictures)) as { better?: unknown; why?: unknown; wrong?: unknown } | null;
  if (!answer || (answer.better !== "V1" && answer.better !== "V2" && answer.better !== "same")) return null;
  const itsName = isNewFirst ? "V1" : "V2";
  const wrong = (Array.isArray(answer.wrong) ? answer.wrong : [])
    .filter((found: unknown): found is { in: string; what: string } => {
      const { in: where, what } = (found ?? {}) as { in?: unknown; what?: unknown };
      return where === itsName && typeof what === "string" && what.trim() !== "";
    })
    .slice(0, MOST_WRONG)
    .map(({ what }) => named(what, isNewFirst));
  return { verdict: answer.better === "same" ? "same" : answer.better === itsName ? "better" : "worse", why: typeof answer.why === "string" ? named(answer.why, isNewFirst) : "", wrong };
}

const RANK = { better: 2, same: 1, worse: 0 };
/** Whether `one` did better beside the author's figure than `other`. */
export const isAhead = (one: Comparison, other: Comparison): boolean => RANK[one.verdict] * 10 - one.wrong.length > RANK[other.verdict] * 10 - other.wrong.length;

/** What goes back to the model when what it proposed does not hold up beside the author's figure. */
export const secondTask = (task: string, tried: readonly string[], { why, wrong }: Comparison): string => `${task}
You proposed this before: ${tried.join("; ").slice(0, 600)}.
A reader who saw both, side by side, was not helped: ${[why, ...wrong].filter(Boolean).join(" ").slice(0, 900)}
Propose other changes to the figure as it was, which do help that reader. If there are none, leave "changes" empty and say so in "answer".`;
