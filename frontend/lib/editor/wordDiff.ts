/** One stretch of a word-level comparison: kept as it was, taken out, or put in. */
export type DiffOp = { op: "keep" | "del" | "ins"; text: string };

/** Past this many tokens on either side the table would be large; the change is shown whole instead. */
const MAX_TOKENS = 600;

/** Each word with the white space after it, so joining the tokens gives the text back exactly and a run of changed words stays one run. */
const tokens = (text: string): string[] => text.match(/^\s+|\S+\s*/g) ?? [];

/**
 * A word-level comparison of `before` and `after` (the longest common run of words), for showing a
 * rewrite as the few words that change instead of one struck paragraph. Deletions come before the
 * insertions that replace them, so the result reads "~~old~~ new".
 */
export function diffWords(before: string, after: string): DiffOp[] {
  const a = tokens(before);
  const b = tokens(after);
  if (a.length > MAX_TOKENS || b.length > MAX_TOKENS) return whole(before, after);

  const table: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }

  const ops: DiffOp[] = [];
  const push = (op: DiffOp["op"], text: string) => {
    const last = ops[ops.length - 1];
    if (last && last.op === op) last.text += text;
    else ops.push({ op, text });
  };
  let i = 0;
  let j = 0;
  let deleted = "";
  let inserted = "";
  const flush = () => {
    if (deleted) push("del", deleted);
    if (inserted) push("ins", inserted);
    deleted = "";
    inserted = "";
  };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      flush();
      push("keep", a[i]);
      i += 1;
      j += 1;
    } else if (j < b.length && (i === a.length || table[i][j + 1] >= table[i + 1][j])) {
      inserted += b[j];
      j += 1;
    } else {
      deleted += a[i];
      i += 1;
    }
  }
  flush();
  return ops;
}

function whole(before: string, after: string): DiffOp[] {
  const ops: DiffOp[] = [];
  if (before) ops.push({ op: "del", text: before });
  if (after) ops.push({ op: "ins", text: after });
  return ops;
}

/** The words the change takes out and puts in, for the card's count. */
export function wordDelta(ops: DiffOp[]): number {
  const count = (op: DiffOp["op"]) => ops.filter((o) => o.op === op).reduce((sum, o) => sum + o.text.split(/\s+/).filter(Boolean).length, 0);
  return count("ins") - count("del");
}
