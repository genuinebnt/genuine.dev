/**
 * Where a draft drifts from the author's voice (AGENT-PLAN §65.2 G1): `findDrift` judges the prose paragraphs the editor extracts
 * (code and directive arguments are already out of it), and this maps each finding back to the text block it is in, so the Checks
 * tab can take the author there and rewrite it.
 */
import type { Node as ProseNode } from "@tiptap/pm/model";
import { extractProseWithMap, mapTextOffsetToPos } from "./grammarMap";
import { findDrift, type VoiceSample } from "./voice";

/** The prose is joined by a blank line, which is what separates paragraphs for the measure. */
const PARAGRAPH_BREAK = "\n\n";

export type DocDrift = {
  /** The text block that drifts, as the range from before it to after it. */
  from: number;
  to: number;
  /** The paragraph's number among the draft's prose paragraphs, counted from 1, as the Checks row names it. */
  paragraph: number;
  sentenceLength: number;
  grade: number;
  /** The author's usual average sentence length and grade, which a rewrite aims for. */
  usualLength: number;
  usualGrade: number;
  message: string;
};

export function driftInDoc(doc: ProseNode, sample: VoiceSample): DocDrift[] {
  const { text, segments } = extractProseWithMap(doc);
  const paragraphs = text.split(PARAGRAPH_BREAK);
  const starts: number[] = [];
  let offset = 0;
  for (const paragraph of paragraphs) {
    starts.push(offset);
    offset += paragraph.length + PARAGRAPH_BREAK.length;
  }
  return findDrift(paragraphs, sample).flatMap((drift): DocDrift[] => {
    const pos = mapTextOffsetToPos(segments, starts[drift.index]);
    if (pos === null) return [];
    const $pos = doc.resolve(pos);
    if ($pos.depth < 1) return [];
    return [{ from: $pos.before($pos.depth), to: $pos.after($pos.depth), paragraph: drift.index + 1, sentenceLength: drift.sentenceLength, grade: drift.grade, usualLength: drift.usualLength, usualGrade: drift.usualGrade, message: drift.message }];
  });
}
