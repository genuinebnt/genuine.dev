import type { ReactNode } from "react";
import { W, range, type MotifDraw } from "./draw";
import { Script, staysFrom, step, type Playback, type Point, type Stop } from "./script";

type Cell = [row: number, column: number];

type Table = {
  rows: number;
  columns: number;
  /** Glyph ids (0 to 2) along the top and left edges, when the table compares two sequences. */
  headers?: { top: number[]; left: number[] };
  /** How full the cell is, 0 to 1 (a larger value is shaded darker). */
  shade: (row: number, column: number) => number;
  /** The earlier cells this one is computed from. */
  inputs: (row: number, column: number) => Cell[];
  /** Cells where the answer came from a match or a taken item. */
  chosen: (row: number, column: number) => boolean;
  /** The route back from the last cell that explains the answer. */
  route: Cell[];
};

const tinted = (play: Playback, fill: string): Playback => ({ ...play, style: { ...play.style, fill } });

const glyph = (id: number, at: Point, key: string | number): ReactNode => {
  if (id === 0) return <circle key={key} className="fl" cx={at.x} cy={at.y} r={3.2} />;
  if (id === 1) return <rect key={key} className="fl" x={at.x - 3} y={at.y - 3} width={6} height={6} rx={1} />;
  return <path key={key} className="fl" d={`M ${at.x} ${at.y - 3.6} L ${at.x + 3.6} ${at.y + 3} L ${at.x - 3.6} ${at.y + 3} Z`} />;
};

/** A table that fills in row order, with markers on the cells each answer is built from, then traces the route that explains the final answer. */
function drawTable(script: Script, table: Table): ReactNode {
  const gutter = table.headers ? 12 : 0;
  const size = { width: Math.min(20, (190 - gutter) / table.columns), height: Math.min(15, 92 / table.rows) };
  const left = (W - gutter - table.columns * size.width) / 2 + gutter;
  const top = 30 + (table.headers ? 12 : 0);
  const centre = (r: number, c: number): Point => ({ x: left + (c + 0.5) * size.width, y: top + (r + 0.5) * size.height });
  const cells: Cell[] = range(table.rows * table.columns).map((i) => [Math.floor(i / table.columns), i % table.columns]);
  const at = (i: number) => step(i, cells.length, 0.06, 0.68);
  const origin = centre(0, 0);
  const follow = (slot: number): Stop[] => [
    { at: 0, o: 0 },
    ...cells.flatMap(([r, c], i) => {
      const input = table.inputs(r, c)[slot];
      const point = input ? centre(input[0], input[1]) : centre(r, c);
      const pose = { x: point.x - origin.x, y: point.y - origin.y, o: input ? 1 : 0 };
      return [{ at: at(i), ...pose }, { at: at(i) + (at(1) - at(0)) * 0.6, ...pose }];
    }),
    { at: 0.72, o: 0 },
  ];
  return (
    <>
      {table.headers && table.headers.top.map((id, c) => glyph(id, { x: centre(0, c + 1).x, y: top - 7 }, `t${c}`))}
      {table.headers && table.headers.left.map((id, r) => glyph(id, { x: left - 8, y: centre(r + 1, 0).y }, `l${r}`))}
      {cells.map(([r, c]) => <rect key={`${r}-${c}`} className="fl" x={left + c * size.width + 1} y={top + r * size.height + 1} width={size.width - 2} height={size.height - 2} rx={3} />)}
      {cells.map(([r, c], i) => <rect key={`f${r}-${c}`} className="a-s" x={left + c * size.width + 1} y={top + r * size.height + 1} width={size.width - 2} height={size.height - 2} rx={3} {...tinted(script.play(staysFrom(at(i))), `color-mix(in oklab, var(--c) ${12 + table.shade(r, c) * 48}%, transparent)`)} />)}
      {cells.map(([r, c], i) => table.chosen(r, c) && <circle key={`m${r}-${c}`} className="hot a-s" cx={centre(r, c).x} cy={centre(r, c).y} r={2.4} {...script.play(staysFrom(at(i)))} />)}
      {[0, 1, 2].map((slot) => <circle key={slot} className="ln wide a-s" cx={origin.x} cy={origin.y} r={Math.min(size.width, size.height) * 0.42} {...script.play(follow(slot))} />)}
      {table.route.slice(1).map(([r, c], i) => <line key={i} className="trace a-s" x1={centre(table.route[i][0], table.route[i][1]).x} y1={centre(table.route[i][0], table.route[i][1]).y} x2={centre(r, c).x} y2={centre(r, c).y} {...script.play(staysFrom(0.74 + (0.14 * i) / table.route.length))} />)}
    </>
  );
}

const sequenceOf = (length: number, int: (a: number, b: number) => number) => range(length).map(() => int(0, 2));

/** Each cell picks the better of skipping an item or taking it and falling back to what the remaining capacity allowed. */
export const dpKnapsack: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const items = range(int(4, 5)).map(() => ({ weight: int(1, 4), value: int(2, 9) }));
  const capacity = int(8, 10);
  const best: number[][] = [range(capacity + 1).map(() => 0)];
  const took: boolean[][] = [range(capacity + 1).map(() => false)];
  items.forEach(({ weight, value }, i) => {
    best.push(range(capacity + 1).map((w) => Math.max(best[i][w], w >= weight ? best[i][w - weight] + value : 0)));
    took.push(range(capacity + 1).map((w) => w >= weight && best[i][w - weight] + value > best[i][w]));
  });
  const peak = Math.max(...best[items.length]) || 1;
  const route: Cell[] = [[items.length, capacity]];
  for (let r = items.length, w = capacity; r > 0; r--) {
    if (took[r][w]) w -= items[r - 1].weight;
    route.push([r - 1, w]);
  }
  return (
    <>
      {script.sheet()}
      {drawTable(script, {
        rows: items.length + 1,
        columns: capacity + 1,
        shade: (r, c) => best[r][c] / peak,
        inputs: (r, c) => (r === 0 ? [] : [[r - 1, c], ...(c >= items[r - 1].weight ? [[r - 1, c - items[r - 1].weight] as Cell] : [])]),
        chosen: (r, c) => took[r][c],
        route,
      })}
    </>
  );
};

/** Matching symbols extend the diagonal; otherwise a cell inherits the better of its upper and left neighbours. */
export const dpLongestCommonSubsequence: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const a = sequenceOf(int(5, 6), int);
  const b = sequenceOf(int(6, 8), int);
  const length: number[][] = range(a.length + 1).map(() => range(b.length + 1).map(() => 0));
  for (let r = 1; r <= a.length; r++) for (let c = 1; c <= b.length; c++) length[r][c] = a[r - 1] === b[c - 1] ? length[r - 1][c - 1] + 1 : Math.max(length[r - 1][c], length[r][c - 1]);
  const route: Cell[] = [[a.length, b.length]];
  for (let r = a.length, c = b.length; r > 0 && c > 0; ) {
    if (a[r - 1] === b[c - 1]) [r, c] = [r - 1, c - 1];
    else if (length[r - 1][c] >= length[r][c - 1]) r--;
    else c--;
    route.push([r, c]);
  }
  const peak = length[a.length][b.length] || 1;
  return (
    <>
      {script.sheet()}
      {drawTable(script, {
        rows: a.length + 1,
        columns: b.length + 1,
        headers: { top: b, left: a },
        shade: (r, c) => length[r][c] / peak,
        inputs: (r, c) => (r === 0 || c === 0 ? [] : a[r - 1] === b[c - 1] ? [[r - 1, c - 1]] : [[r - 1, c], [r, c - 1]]),
        chosen: (r, c) => r > 0 && c > 0 && a[r - 1] === b[c - 1],
        route,
      })}
    </>
  );
};

/** Each cell is the cheapest of a substitution (diagonal), a deletion (above) or an insertion (left). */
export const dpEditDistance: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const a = sequenceOf(int(5, 6), int);
  const b = sequenceOf(int(6, 7), int);
  const cost: number[][] = range(a.length + 1).map((r) => range(b.length + 1).map((c) => (r === 0 ? c : c === 0 ? r : 0)));
  for (let r = 1; r <= a.length; r++) for (let c = 1; c <= b.length; c++) cost[r][c] = Math.min(cost[r - 1][c - 1] + (a[r - 1] === b[c - 1] ? 0 : 1), cost[r - 1][c] + 1, cost[r][c - 1] + 1);
  const route: Cell[] = [[a.length, b.length]];
  for (let r = a.length, c = b.length; r > 0 || c > 0; ) {
    if (r > 0 && c > 0 && cost[r][c] === cost[r - 1][c - 1] + (a[r - 1] === b[c - 1] ? 0 : 1)) [r, c] = [r - 1, c - 1];
    else if (r > 0 && cost[r][c] === cost[r - 1][c] + 1) r--;
    else c--;
    route.push([r, c]);
  }
  const peak = Math.max(...cost.flat()) || 1;
  return (
    <>
      {script.sheet()}
      {drawTable(script, {
        rows: a.length + 1,
        columns: b.length + 1,
        headers: { top: b, left: a },
        shade: (r, c) => 1 - cost[r][c] / peak,
        inputs: (r, c) => (r === 0 || c === 0 ? [] : [[r - 1, c - 1], [r - 1, c], [r, c - 1]]),
        chosen: (r, c) => r > 0 && c > 0 && a[r - 1] === b[c - 1],
        route,
      })}
    </>
  );
};
