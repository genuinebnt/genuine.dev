import type { AnswerBy } from "../admin/client";
import type { KeptChanges } from "./askBlock";
import type { Comparison } from "./clearer";

/**
 * What was asked about one item of a post and what came back (board AskOnItem.html): the author's lines, the answers, and every version of
 * the item that was written. The post itself is not touched here; which version stands in it is read by comparing the two.
 */

/** Changes that are taken one by one, and which of them this version has. */
export type Ticks = KeptChanges & {
  on: number[];
  /** For each change, the numbers in it that nothing around the item says. */
  notSaid: string[][];
};

export type Version = {
  /** The whole item as this version has it, in Markdown. */
  markdown: string;
  ticks?: Ticks;
  /** How a reader who saw both found it beside the one it was made from. */
  compared?: Comparison;
  /** What the author should look at before keeping it. */
  notes: string[];
  /** Sentences it leaves out although they were to stay. */
  lost: string[];
  /** Which model wrote it, where the site chose. */
  by?: AnswerBy;
};

export type Turn = {
  id: string;
  asked: string;
  /** The part or the words it was about, when it was not the whole item. */
  about?: string;
  said: string;
  state: "writing" | "answered" | "stopped" | "failed";
  /** Which model answered, where the site chose. */
  by?: AnswerBy;
};

export type Talk = {
  /** The item as the author has it. Empty for something that is to be added. */
  yours: string;
  versions: Version[];
  turns: Turn[];
  /** The version being looked at: 0 is the author's own. */
  at: number;
  /** Whether a version still waits for the author to keep it or leave it. */
  waits: boolean;
};

export const newTalk = (yours: string): Talk => ({ yours, versions: [], turns: [], at: 0, waits: false });

export const textAt = (talk: Talk, at: number): string => (at === 0 ? talk.yours : (talk.versions[at - 1]?.markdown ?? talk.yours));

/** Whether nothing of a version is left: none of its changes is ticked, or those that are need one that is not. */
export const isUndone = (version: Version | undefined): boolean => version?.ticks !== undefined && version.markdown === version.ticks.base;

/** Which version the post has, when the item reads `now`. The one looked at counts first, as two versions can read the same; one that is
 * undone reads as what it was made from, and is not in the post for that. */
export function inPost(talk: Talk, now: string): number | null {
  if (!isUndone(talk.versions[talk.at - 1]) && textAt(talk, talk.at) === now) return talk.at;
  if (talk.yours === now) return 0;
  const found = talk.versions.findLastIndex((version) => version.markdown === now && !isUndone(version));
  return found < 0 ? null : found + 1;
}

/** The talk after the item was edited by hand: what the post says then is the author's own version. `before` is what it said until now. */
export function edited(talk: Talk, before: string, now: string): Talk {
  if (before === now || inPost(talk, now) !== null) return talk;
  return { ...talk, yours: now, at: inPost(talk, before) === talk.at ? 0 : talk.at };
}

export const isWriting = ({ turns }: Talk): boolean => turns.at(-1)?.state === "writing";
/** Whether there is something to look at that the author has not decided about. */
export const isReady = (talk: Talk): boolean => talk.waits && !isWriting(talk);

export const asked = (talk: Talk, turn: Pick<Turn, "id" | "asked" | "about">): Talk => ({ ...talk, turns: [...talk.turns, { ...turn, said: "", state: "writing" }] });

const withTurn = (talk: Talk, id: string, change: Partial<Turn>): Talk => ({ ...talk, turns: talk.turns.map((turn) => (turn.id === id ? { ...turn, ...change } : turn)) });

/** What came back for one line: words, versions of the item, which of them to look at first, and which model it is by. */
export type Answer = { said: string; versions: Version[]; look?: number; by?: AnswerBy };

/** Who wrote an answer that took several asks. Only one the light model did all of is its own. */
export function byAll(told: AnswerBy[]): AnswerBy | undefined {
  const strong = told.findLast(({ job }) => job === null);
  if (!strong) return told.at(-1);
  const light = told.find(({ job }) => job !== null)?.model ?? told.find(({ started }) => started !== null)?.started;
  return { ...strong, started: light ?? null };
}

/** The answer to a line, with the versions it made. The one numbered `look` among them is looked at next. */
export function answered(talk: Talk, id: string, { said, versions, look = 0, by }: Answer): Talk {
  const next = withTurn(talk, id, { said, state: "answered", ...(by && { by }) });
  return versions.length === 0 ? next : { ...next, versions: [...talk.versions, ...versions.map((version) => ({ ...version, ...(by && { by }) }))], at: talk.versions.length + 1 + look, waits: true };
}

export const ended = (talk: Talk, id: string, state: "stopped" | "failed", said: string): Talk => withTurn(talk, id, { state, said });

export const lookAt = (talk: Talk, at: number): Talk => ({ ...talk, at });
export const decided = (talk: Talk, at: number): Talk => ({ ...talk, at, waits: false });

export function withVersion(talk: Talk, at: number, change: Partial<Version>): Talk {
  return { ...talk, waits: true, versions: talk.versions.map((version, index) => (index === at - 1 ? { ...version, ...change } : version)) };
}

export const versionName = (at: number): string => (at === 0 ? "Yours" : `Version ${at}`);

/** Enough for the model to know what "it" and "the first one" are, with room left for the question. */
const HISTORY_ROOM = 1_500;
const LINE_ROOM = 240;
const short = (text: string) => (text.length > LINE_ROOM ? `${text.slice(0, LINE_ROOM)}…` : text).replace(/\s+/g, " ").trim();

/** What was said about the item so far, for the model to go on from; empty when this is the first question. */
export function soFar(talk: Talk): string {
  const lines: string[] = [];
  let room = HISTORY_ROOM;
  for (const { asked: line, said, state } of talk.turns.toReversed()) {
    if (state !== "answered") continue;
    const told = `The author asked: ${short(line)}\nYou answered: ${short(said) || "You wrote a new version."}`;
    room -= told.length;
    if (room < 0) break;
    lines.unshift(told);
  }
  if (lines.length === 0) return "";
  const own = talk.at > 0 && talk.yours ? `\nBefore any of it the author had written: ${short(talk.yours)}` : "";
  return `You are going on with this author. What was said about it before:\n${lines.join("\n")}${own}\nThe text you are given is ${talk.at === 0 ? "the author's own version" : `version ${talk.at}`}. Now the author asks:`;
}

/** A talk as it is stored with the post, and what finds its item again. */
export type StoredTalk = {
  talk: Talk;
  /** The item as it stood in the post, how far down, and the block before it. */
  here: string;
  index: number;
  before: string;
  /** Whether it is about something to be added, which has no place of its own until it is kept. */
  adds: boolean;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const words = (value: unknown): string[] => (Array.isArray(value) ? value.filter((one): one is string => typeof one === "string") : []);

function readTicks(value: unknown): Ticks | undefined {
  if (!isRecord(value) || typeof value.name !== "string" || typeof value.base !== "string" || !Array.isArray(value.changes)) return undefined;
  const changes = value.changes.filter((one): one is { words: string; edit: unknown } => isRecord(one) && typeof one.words === "string" && "edit" in one);
  if (changes.length !== value.changes.length) return undefined;
  const on = (Array.isArray(value.on) ? value.on : []).filter((index): index is number => Number.isInteger(index) && index >= 0 && index < changes.length);
  const notSaid = Array.isArray(value.notSaid) ? value.notSaid : [];
  return { name: value.name, base: value.base, changes, about: value.about as Ticks["about"], ...(value.toList === true && { toList: true }), on, notSaid: changes.map((_, index) => words(notSaid[index])) };
}

function readBy(value: unknown): { by?: AnswerBy } {
  if (!isRecord(value) || typeof value.model !== "string") return {};
  return { by: { model: value.model, job: typeof value.job === "string" ? (value.job as AnswerBy["job"]) : null, started: typeof value.started === "string" ? value.started : null } };
}

function readVersion(value: unknown): Version | null {
  if (!isRecord(value) || typeof value.markdown !== "string") return null;
  return { markdown: value.markdown, ticks: readTicks(value.ticks), compared: isRecord(value.compared) ? (value.compared as Comparison) : undefined, notes: words(value.notes), lost: words(value.lost), ...readBy(value.by) };
}

function readTurn(value: unknown): Turn | null {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.asked !== "string") return null;
  const about = typeof value.about === "string" ? { about: value.about } : {};
  const line = { id: value.id, asked: value.asked, ...about, ...readBy(value.by) };
  // Nobody is writing it any more once the page it was asked from is gone.
  if (value.state === "answered" || value.state === "failed" || value.state === "stopped") return { ...line, said: typeof value.said === "string" ? value.said : "", state: value.state };
  return { ...line, said: "The page was closed before this was answered. Ask it again.", state: "stopped" };
}

/** Reads what `keep` stored; `null` for anything that is not a talk. */
export function readStored(value: unknown): StoredTalk | null {
  if (!isRecord(value) || !isRecord(value.talk) || typeof value.here !== "string") return null;
  const { yours, versions, turns, at, waits } = value.talk;
  if (typeof yours !== "string" || !Array.isArray(versions) || !Array.isArray(turns)) return null;
  const read = versions.map(readVersion);
  const lines = turns.map(readTurn);
  if (read.includes(null) || lines.includes(null)) return null;
  return {
    talk: { yours, versions: read as Version[], turns: lines as Turn[], at: Number.isInteger(at) && (at as number) >= 0 && (at as number) <= read.length ? (at as number) : 0, waits: waits === true },
    here: value.here,
    index: Number.isInteger(value.index) ? (value.index as number) : 0,
    before: typeof value.before === "string" ? value.before : "",
    adds: value.adds === true,
  };
}
