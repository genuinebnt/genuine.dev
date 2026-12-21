/**
 * Reader questions to answers (AGENT-PLAN N13): the model asks what a reader meeting a section cold would ask, the author
 * answers in a line, and the answer becomes a sentence only once the author has said it. Nothing here writes for the author:
 * the model phrases what the answer says, and the card shows the author's own line beside it.
 */
import type { Node as ProseNode } from "@tiptap/pm/model";

const MAX_QUESTIONS = 5;
const MAX_QUESTION_CHARS = 180;
const MIN_SECTION_WORDS = 60;
/** A question whose words are mostly found in one paragraph elsewhere in the post is already answered there. */
const ANSWERED_SHARE = 0.75;
const MIN_CONTENT_WORDS = 3;

export type QuestionSection = { id: string; heading: string; text: string; /** Where the section ends: a new paragraph goes here. */ end: number };

/** Sections with enough prose to ask about, each ending where its last block ends. Code is not read. */
export function questionSections(doc: ProseNode): QuestionSection[] {
  const sections: QuestionSection[] = [];
  let heading = "Opening";
  let text = "";
  let end = 0;
  const close = () => {
    if (text.split(/\s+/).filter(Boolean).length >= MIN_SECTION_WORDS) sections.push({ id: `s${sections.length + 1}`, heading, text: text.trim(), end });
    text = "";
  };
  doc.forEach((node, offset) => {
    if (node.type.name === "heading") {
      close();
      heading = node.textContent.trim() || "Untitled";
      end = offset + node.nodeSize;
      return;
    }
    if (node.type.name !== "codeBlock") text += `${node.textContent}\n`;
    end = offset + node.nodeSize;
  });
  close();
  return sections;
}

export const questionInstruction = () =>
  'You are a reader meeting a technical blog post cold. You receive a JSON array of sections, each {"id", "heading", "text"}. For the sections where a careful newcomer would stop and wonder something the text does not settle, write one question (two at most) that the author alone could answer: a "why not" or "what happens if" or "how do you know", not a request for more detail. Do not answer the questions and do not ask what the text already states. Answer with ONLY a JSON array of {"id", "question"}, or [] when nothing is missing.';

export type ReaderQuestion = { id: string; sectionId: string; heading: string; question: string; end: number };

function jsonArray(answer: string): unknown {
  const start = answer.indexOf("[");
  const end = answer.lastIndexOf("]");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(answer.slice(start, end + 1));
  } catch {
    return null;
  }
}

const normal = (question: string) => question.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();

/** `Why not …?` and `Why does …?` are one kind; "Never ask this kind" matches on the first two words. */
export function questionKind(question: string): string {
  return normal(question).split(" ").slice(0, 2).join(" ");
}

const STOP = new Set("that this with from have what when where which would could should about into than then they them their there does just only also been being were your".split(" "));
const contentWords = (text: string) => [...new Set(normal(text).split(" ").filter((word) => word.length >= 4 && !STOP.has(word)))];

/** Whether another section already settles the question: most of its content words sit in one paragraph there. */
export function alreadyAnswered(question: string, sections: QuestionSection[], own: string): boolean {
  const words = contentWords(question);
  if (words.length < MIN_CONTENT_WORDS) return false;
  for (const section of sections) {
    if (section.id === own) continue;
    for (const paragraph of section.text.split("\n")) {
      const present = new Set(normal(paragraph).split(" "));
      if (words.filter((word) => present.has(word)).length / words.length >= ANSWERED_SHARE) return true;
    }
  }
  return false;
}

/**
 * The questions the model gave, kept to what can be asked: a real question of sane length about a section that was sent, not
 * one the post already answers elsewhere, not one the author dismissed or whose kind they never want, at most five.
 */
export function readQuestions(answer: string, sections: QuestionSection[], filter: { dismissed: Set<string>; neverKinds: Set<string> }): { questions: ReaderQuestion[]; unreadable: boolean } {
  const list = jsonArray(answer);
  if (!Array.isArray(list)) return { questions: [], unreadable: true };
  const questions: ReaderQuestion[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (typeof item !== "object" || item === null) continue;
    const { id, question } = item as { id?: unknown; question?: unknown };
    const section = sections.find((candidate) => candidate.id === id);
    if (!section || typeof question !== "string") continue;
    const text = question.trim();
    const key = normal(text);
    if (!text.endsWith("?") || text.length > MAX_QUESTION_CHARS || seen.has(key) || filter.dismissed.has(key) || filter.neverKinds.has(questionKind(text))) continue;
    if (alreadyAnswered(text, sections, section.id)) continue;
    seen.add(key);
    questions.push({ id: `q${questions.length + 1}`, sectionId: section.id, heading: section.heading, question: text, end: section.end });
    if (questions.length === MAX_QUESTIONS) break;
  }
  return { questions, unreadable: false };
}

export const dismissKey = (question: string) => normal(question);

export const phraseInstruction = (question: string, line: string) =>
  `A reader asked: ${question}\nThe author answered: ${line}\nWrite one or two sentences for the post that answer the question using only what the author said, in plain prose with the author's own words kept where you can. Add no fact that is not in the answer. Answer with the sentences only.`;

/** A phrasing that brings in a number the author never said is not theirs; the card then shows their line alone. */
export function phrasingTrue(line: string, phrased: string): boolean {
  const numbers = (text: string) => text.match(/\d[\d,.]*/g) ?? [];
  const said = new Set(numbers(line));
  return numbers(phrased).every((number) => said.has(number));
}
