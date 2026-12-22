import type { Node as ProseNode } from "@tiptap/pm/model";
import { CODE_BLOCK_SPOKEN, tidySpeech } from "../readAloud";
import { splitSentences } from "./styleChecks";

/** One sentence of the draft as it is read to its author, and where it is. */
export type SpokenSentence = { from: number; to: number; text: string };

/** The draft's sentences in order. Code blocks are named, not read; inline code is read as written, since the author knows it. */
export function draftSentences(doc: ProseNode): SpokenSentence[] {
  const sentences: SpokenSentence[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const start = pos + 1;
    if (node.type.spec.code) {
      if (node.content.size > 0) sentences.push({ from: start, to: start + node.content.size, text: CODE_BLOCK_SPOKEN });
      return false;
    }
    // One character for each inline node that is not text, so an offset in the text is an offset in the block.
    const text = node.textBetween(0, node.content.size, undefined, " ");
    for (const sentence of splitSentences(text)) {
      const spoken = tidySpeech(sentence.text);
      if (/[\p{L}\p{N}]/u.test(spoken)) sentences.push({ from: start + sentence.from, to: start + sentence.to, text: spoken });
    }
    return false;
  });
  return sentences;
}

/** The sentence the caret is in, or the next one after it; the first when there is none. */
export function sentenceAt(sentences: SpokenSentence[], caret: number): number {
  return Math.max(0, sentences.findIndex((sentence) => caret <= sentence.to));
}
