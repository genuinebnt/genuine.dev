import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { codepointOffsetsToUtf16, type BlockPassage, type BlockSegment } from "./grammarMap";
import { loadedRenderer, type PassageWire } from "./renderWasm";

const read = new WeakMap<ProseMirrorNode, BlockPassage[]>();

/** The sentences of a `:::` block. A node never changes, so each version of a block is read once. */
export function blockPassages(node: ProseMirrorNode): BlockPassage[] {
  let passages = read.get(node);
  if (!passages) {
    const source = String(node.attrs.source ?? "");
    passages = inUtf16(source, loadedRenderer().passages(source));
    read.set(node, passages);
  }
  return passages;
}

/** The renderer counts characters, and the editor counts UTF-16 units. */
export function inUtf16(source: string, passages: PassageWire[]): BlockPassage[] {
  const inSource = codepointOffsetsToUtf16(source);
  return passages.map(({ text, runs, stand_ins }) => {
    const inText = codepointOffsetsToUtf16(text);
    return {
      text,
      runs: runs.map(([from, written, length]) => ({ textFrom: inText[from], textTo: inText[from + length], sourceFrom: inSource[written] })),
      standIns: stand_ins.map(([from, to]) => ({ from: inText[from], to: inText[to] })),
    };
  });
}

/** Words of a block: which block, where in its source, and which of the same words in the block they are, counted from 0. */
export type BlockWords = { pos: number; from: number; to: number; words: string; nth: number };

/** What `text.slice(from, to)` is in the block it was read from, or `null` when it is not words of one block. */
export function wordsInBlock(text: string, blocks: BlockSegment[], from: number, to: number): BlockWords | null {
  const start = blocks.find((run) => from >= run.textFrom && from < run.textTo);
  const end = start && blocks.find((run) => run.pos === start.pos && to > run.textFrom && to <= run.textTo);
  if (!start || !end) return null;
  const sourceFrom = start.sourceFrom + from - start.textFrom;
  const sourceTo = end.sourceFrom + to - end.textFrom;
  if (sourceTo <= sourceFrom) return null;
  const words = text.slice(from, to);
  const first = blocks.find((run) => run.pos === start.pos)?.textFrom ?? from;
  return { pos: start.pos, from: sourceFrom, to: sourceTo, words, nth: findWords(text.slice(first, from), words).length };
}

/** Where `words` stand in `text` as whole words. Line breaks and curly quotes, which rendering changes, count as the same. */
export function findWords(text: string, words: string): { from: number; to: number }[] {
  const plain = (value: string) => value.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
  const pattern = plain(words)
    .split(/\s+/)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  if (!pattern) return [];
  const whole = new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "gu");
  return [...plain(text).matchAll(whole)].map((match) => ({ from: match.index, to: match.index + match[0].length }));
}
