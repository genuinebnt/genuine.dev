/**
 * What a change did to the draft's top-level blocks, so each kind can move the way the board draws it: a rewritten block shows
 * its words struck and added, a new one rises, a removed one shrinks away and a moved one glides (docs/redesign/AgentMotion).
 */
export type Block = {
  /** Everything that makes the block what it is; two equal keys are the same block. */
  key: string;
  type: string;
  text: string;
};

export type BlockDiff = {
  /** Index pairs of blocks that are the same and in the same order. */
  kept: { from: number; to: number }[];
  /** Index pairs of blocks rewritten in place. */
  changed: { from: number; to: number }[];
  inserted: number[];
  removed: number[];
  moved: { from: number; to: number }[];
};

/** Two blocks of one type are the same block rewritten when this share of the shorter one's words is in the other. */
const SAME_BLOCK_OVERLAP = 0.3;

function commonBlocks(before: Block[], after: Block[]): { from: number; to: number }[] {
  const table = Array.from({ length: before.length + 1 }, () => new Uint32Array(after.length + 1));
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      table[i][j] = before[i].key === after[j].key ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const pairs: { from: number; to: number }[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length && j < after.length) {
    if (before[i].key === after[j].key) pairs.push({ from: i++, to: j++ });
    else if (table[i + 1][j] >= table[i][j + 1]) i += 1;
    else j += 1;
  }
  return pairs;
}

const words = (text: string) => new Set(text.toLowerCase().split(/\s+/).filter(Boolean));

function alike(a: Block, b: Block): boolean {
  if (a.type !== b.type) return false;
  const one = words(a.text);
  const two = words(b.text);
  const shorter = Math.min(one.size, two.size);
  if (shorter === 0) return false;
  let shared = 0;
  for (const word of one) if (two.has(word)) shared += 1;
  return shared / shorter >= SAME_BLOCK_OVERLAP;
}

export function diffBlocks(before: Block[], after: Block[]): BlockDiff {
  const kept = commonBlocks(before, after);
  const keptFrom = new Set(kept.map((pair) => pair.from));
  const keptTo = new Set(kept.map((pair) => pair.to));
  const gone = before.map((_, index) => index).filter((index) => !keptFrom.has(index));
  const fresh = after.map((_, index) => index).filter((index) => !keptTo.has(index));
  const taken = new Set<number>();
  const take = (match: (to: number) => boolean): number | undefined => {
    const to = fresh.find((index) => !taken.has(index) && match(index));
    if (to !== undefined) taken.add(to);
    return to;
  };

  const moved: BlockDiff["moved"] = [];
  const rest: number[] = [];
  for (const from of gone) {
    const to = take((index) => after[index].key === before[from].key);
    if (to === undefined) rest.push(from);
    else moved.push({ from, to });
  }
  const changed: BlockDiff["changed"] = [];
  const removed: number[] = [];
  for (const from of rest) {
    const to = take((index) => alike(before[from], after[index]));
    if (to === undefined) removed.push(from);
    else changed.push({ from, to });
  }
  return { kept, changed, inserted: fresh.filter((index) => !taken.has(index)), removed, moved };
}

/** How many blocks the change touched; a long one is shown as a single highlight. */
export const touched = (diff: BlockDiff) => diff.changed.length + diff.inserted.length + diff.removed.length + diff.moved.length;
