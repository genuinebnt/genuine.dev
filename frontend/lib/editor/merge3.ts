/**
 * Three-way merge of a post's Markdown, by block: what the owner typed (`ours`) and what was saved on the server meanwhile
 * (`theirs`, for example by the assistant), both measured against the text the editor loaded (`base`). Two changes to different
 * blocks both stay; two different changes to the same block are a conflict, and the owner chooses.
 */

/** Splits on blank lines, except inside a fenced code block, where a blank line is part of the code. */
export function splitBlocks(text: string): string[] {
  const blocks: string[] = [];
  let current: string[] = [];
  let fence: string | null = null;
  for (const line of text.split("\n")) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (fence === null) fence = marker[0];
      else if (marker[0] === fence) fence = null;
    }
    if (fence === null && line.trim() === "" && !marker) {
      if (current.length) blocks.push(current.join("\n"));
      current = [];
    } else {
      current.push(line);
    }
  }
  if (current.length) blocks.push(current.join("\n"));
  return blocks;
}

/** For each index of `a`, the index of the block of `b` it is matched to in a longest common subsequence, or -1. */
function matches(a: string[], b: string[]): number[] {
  const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const matched = new Array<number>(a.length).fill(-1);
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) matched[i++] = j++;
    else if (table[i + 1][j] >= table[i][j + 1]) i++;
    else j++;
  }
  return matched;
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((block, index) => block === b[index]);

export type Merged = {
  text: string;
  /** How many blocks of `theirs` changed against `base` and are now in the text: what the owner is told was merged. */
  taken: number;
};

/** The merged text, or `null` when both sides changed the same place differently. */
export function mergeThreeWay(base: string, ours: string, theirs: string): Merged | null {
  if (ours === base) return { text: theirs, taken: countChanged(base, theirs) };
  if (theirs === base || theirs === ours) return { text: ours, taken: 0 };
  const baseBlocks = splitBlocks(base);
  const ourBlocks = splitBlocks(ours);
  const theirBlocks = splitBlocks(theirs);
  const ourMatch = matches(baseBlocks, ourBlocks);
  const theirMatch = matches(baseBlocks, theirBlocks);

  const merged: string[] = [];
  let taken = 0;
  let baseAt = 0;
  let ourAt = 0;
  let theirAt = 0;
  // A sync point is a block all three texts share; the stretches between two of them are decided one at a time.
  const syncs = baseBlocks.flatMap((_, index) => (ourMatch[index] >= 0 && theirMatch[index] >= 0 ? [index] : []));
  for (const sync of [...syncs, baseBlocks.length]) {
    const ourEnd = sync === baseBlocks.length ? ourBlocks.length : ourMatch[sync];
    const theirEnd = sync === baseBlocks.length ? theirBlocks.length : theirMatch[sync];
    const fromBase = baseBlocks.slice(baseAt, sync);
    const fromOurs = ourBlocks.slice(ourAt, ourEnd);
    const fromTheirs = theirBlocks.slice(theirAt, theirEnd);
    if (same(fromOurs, fromBase)) {
      merged.push(...fromTheirs);
      if (!same(fromTheirs, fromBase)) taken += Math.max(fromTheirs.length, fromBase.length);
    } else if (same(fromTheirs, fromBase) || same(fromTheirs, fromOurs)) {
      merged.push(...fromOurs);
    } else {
      return null;
    }
    if (sync < baseBlocks.length) merged.push(baseBlocks[sync]);
    baseAt = sync + 1;
    ourAt = ourEnd + 1;
    theirAt = theirEnd + 1;
  }
  return { text: merged.join("\n\n"), taken };
}

function countChanged(base: string, changed: string): number {
  const before = splitBlocks(base);
  const after = splitBlocks(changed);
  const kept = matches(before, after).filter((index) => index >= 0).length;
  return Math.max(before.length, after.length) - kept;
}
