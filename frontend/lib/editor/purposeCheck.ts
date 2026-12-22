/**
 * Comparing a draft with its purpose lines (EditorRoom board, section 4): what the model is asked, and its answer checked
 * before any of it is shown. It marks and suggests; it never edits the post.
 */

import type { Node } from "@tiptap/pm/model";
import { jsonObject } from "./jsonAnswer";
import { PURPOSE_LIMIT, sectionsOf, type PurposeSection } from "./purposes";

/** The most of the draft that is sent; a longer one is cut evenly, so that every section is still read. */
const MATERIAL_CHARS = 90_000;
const REASON_CHARS = 160;

/** A verdict belongs to a line, or for a suggestion to a heading without one, so it follows a moved section and goes away with an edit. */
export type LineVerdict = { met: true } | { met: false; why: string; at: number | null };
export type PurposeReport = {
  lines: Map<string, LineVerdict>;
  /** Suggested lines by heading. */
  suggested: Map<string, string>;
  /** `part` is the words of the promise that no section delivers. */
  promise: { text: string; met: boolean; part: string | null; why: string } | null;
};

export const compareInstruction = (): string =>
  [
    "You compare a draft with what its author says each section is for. The selection is JSON: `promise` is what the reader can do after the post (it may be empty), and `sections` lists each section with its `id`, `heading`, `purpose` (it may be empty) and `text`, whose blocks start with their number as [n].",
    "For a section with a purpose, decide whether its text does that. Be generous about wording and strict about substance: a subject it never reaches is not met. When a purpose names an order (one thing before, after or without another), find the first block of each and give their numbers as `order`: the block that should come first, then the one that should come second. It is not met when the first number is the larger.",
    "For a section without a purpose that has text, write one in the author's voice: one plain sentence that starts with a verb and says what the section does, under 90 characters.",
    "For a promise, decide whether the sections together deliver it. When they do not, copy the exact words of the promise that are missing.",
    'Answer with one JSON object and nothing else: {"sections":[{"id":1,"met":true},{"id":2,"met":false,"why":"The code comes first","at":9,"order":[11,9]},{"id":3,"suggest":"Show how a reused address fools a CAS."}],"promise":{"met":false,"part":"and say why it is safe","why":"No section says why it is safe."}}',
    "`why` is one short plain sentence. `at` is the number of the block that shows it, or null. Leave `promise` out when it is empty. Judge only what is written.",
  ].join("\n");

type Part = PurposeSection & { id: number; from: number; to: number; text: string };

function partsOf(doc: Node): Part[] {
  const sections = sectionsOf(doc);
  const parts: Part[] = sections.map((section, index) => ({ ...section, id: index + 1, from: 0, to: 0, text: "" }));
  let current = -1;
  doc.forEach((node, _pos, index) => {
    if (node.type.name === "heading") {
      current += 1;
      parts[current].from = index + 1;
      parts[current].to = index + 1;
      return;
    }
    if (current < 0) return;
    parts[current].to = index + 1;
    const text = node.textBetween(0, node.content.size, "\n", " ").trim();
    if (text) parts[current].text += `[${index + 1}] ${node.type.name === "codeBlock" ? "(code) " : ""}${text}\n`;
  });
  return parts;
}

/** The draft as the model is given it. */
export function compareMaterial(doc: Node, promise: string): string {
  const parts = partsOf(doc);
  const total = parts.reduce((sum, part) => sum + part.text.length, 0);
  const share = Math.min(1, MATERIAL_CHARS / Math.max(1, total));
  return JSON.stringify({ promise: promise.trim(), sections: parts.map(({ id, heading, line, text }) => ({ id, heading, purpose: line, text: share < 1 ? text.slice(0, Math.floor(text.length * share)) : text })) });
}

const sentence = (value: unknown, limit: number): string => {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  return text.length <= limit ? text : "";
};

/** The answer as marks; null when it is not the object asked for. A verdict without a reason, on an unknown section, or about a line that is not there is dropped. */
export function readComparison(answer: string, doc: Node, promise: string): PurposeReport | null {
  const value = jsonObject(answer);
  if (!value || !Array.isArray(value.sections)) return null;
  const parts = new Map(partsOf(doc).map((part) => [part.id, part]));
  const report: PurposeReport = { lines: new Map(), suggested: new Map(), promise: null };
  for (const item of value.sections as unknown[]) {
    const { id, met, why, at, order, suggest } = (item ?? {}) as Record<string, unknown>;
    const part = parts.get(Number(id));
    if (!part) continue;
    if (!part.line) {
      const line = sentence(suggest, PURPOSE_LIMIT);
      if (line && part.text && part.heading) report.suggested.set(part.heading, line);
      continue;
    }
    const reason = sentence(why, REASON_CHARS);
    // The numbers it gave decide an order, not its verdict: a small model can call the right order wrong.
    const inOrder = Array.isArray(order) && order.length === 2 && Number(order[0]) < Number(order[1]);
    if (met === true || (met === false && inOrder)) report.lines.set(part.line, { met: true });
    else if (met === false && reason) report.lines.set(part.line, { met: false, why: reason, at: typeof at === "number" && at >= part.from && at <= part.to ? at : null });
  }
  const text = promise.trim();
  const said = value.promise as Record<string, unknown> | undefined;
  if (text && said && typeof said.met === "boolean") {
    const why = sentence(said.why, REASON_CHARS);
    const part = sentence(said.part, text.length);
    if (said.met) report.promise = { text, met: true, part: null, why: "" };
    else if (why) report.promise = { text, met: false, part: part && text.includes(part) ? part : null, why };
  }
  return report;
}
