/** An answer turned into work of the owner's own (AGENT-PLAN §41, "Turn a conversation into work"). */
import type { IdeaFields } from "../contentTools";

const TITLE_CHARS = 120;
const NOTE_CHARS = 500;

const plain = (line: string) =>
  line
    .replace(/^\s*(#{1,6}|[-*+>]|\d+[.)])\s+/, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]/g, "")
    .trim();

const cut = (text: string, most: number) => (text.length <= most ? text : `${text.slice(0, text.lastIndexOf(" ", most - 1) > most / 2 ? text.lastIndexOf(" ", most - 1) : most - 1)}…`);

const headingOf = (answer: string) => answer.split("\n").find((line) => /^#{1,6}\s+\S/.test(line));

/** What to call an answer: its first heading, else the question that was asked. */
export const titleOf = (question: string, answer: string) => cut(plain(headingOf(answer) ?? question.split("\n")[0]) || "From a conversation", TITLE_CHARS);

/** The idea an answer holds: its first heading names it, else the question that was asked; the answer's start is the note. */
export function ideaFrom(question: string, answer: string): IdeaFields {
  const lines = answer.split("\n");
  const heading = headingOf(answer);
  const note = lines
    .filter((line) => line !== heading)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { title: titleOf(question, answer), topic: null, target_date: null, note: cut(note, NOTE_CHARS) };
}
