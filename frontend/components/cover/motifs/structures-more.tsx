import { range, type MotifDraw } from "./draw";
import { Script, choreograph, during, staysFrom, type Placement, type Stop } from "./script";
import { beat, box, disc, glow, line, outline, pop, spread, until, wideTravel, way, type Way } from "./story";

type LaneOp = "pushBack" | "pushFront" | "popBack" | "popFront";

/** Plays a sequence of pushes and pops on a row of boxes; `slot` says where the `position`th of `length` items sits. */
function laneStory(script: Script, ops: LaneOp[], slot: (position: number, length: number) => number, outside: (op: LaneOp) => number, y = 75) {
  const items = ops.filter((op) => op.startsWith("push")).length;
  const queue: number[] = [];
  const snapshots: Placement[][] = [];
  const place = (extra?: { id: number; x: number }): Placement[] => {
    const frame: Placement[] = range(items).map(() => undefined);
    queue.forEach((id, position) => (frame[id] = { x: slot(position, queue.length), y }));
    if (extra) frame[extra.id] = { x: extra.x, y };
    return frame;
  };
  let next = 0;
  snapshots.push(place());
  ops.forEach((op) => {
    if (op.startsWith("push")) {
      const id = next++;
      snapshots.push(place({ id, x: outside(op) }));
      if (op === "pushBack") queue.push(id);
      else queue.unshift(id);
    } else {
      const id = op === "popBack" ? (queue[queue.length - 1] as number) : queue[0];
      snapshots.push(place({ id, x: outside(op) }));
      if (op === "popBack") queue.pop();
      else queue.shift();
    }
    snapshots.push(place());
  });
  return choreograph(script, snapshots);
}

/** Last in, first out: the plate put on top is the first one taken off. */
export const dsStack: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const pushes = int(4, 5);
  const pops = pushes - 1;
  const level = (i: number) => 112 - i * 17;
  const pushed = (i: number) => beat(i, pushes, 0.06, 0.4);
  const popped = (i: number) => beat(pushes - 1 - i, pushes, 0.5, 0.88);
  return (
    <>
      {script.sheet()}
      {line(80, 120, 160, 120, { cls: "ln wide" })}
      {range(pushes).map((i) => box(86, level(i) - 6, 68, 14, { key: i, cls: i === 0 ? "fl" : "fl lit", play: script.play(i > 0 ? [{ at: 0, o: 0, y: -30 }, { at: pushed(i) - 0.02, o: 0, y: -30 }, { at: pushed(i), o: 1 }, { at: popped(i), o: 1 }, { at: popped(i) + 0.05, o: 0, x: 70 }] : [{ at: 0, o: 0, y: -30 }, { at: pushed(i) - 0.02, o: 0, y: -30 }, { at: pushed(i), o: 1 }, { at: 0.93, o: 1 }, { at: 0.97, o: 0 }], { rest: 0.45 }) }))}
      {disc(176, level(0), 4.5, { cls: "hot", play: script.play(way([...range(pushes).map((i): Way => [176, level(i), pushed(i)]), ...range(pops).map((k): Way => [176, level(pushes - 2 - k), popped(pushes - 1 - k) + 0.05])])) })}
    </>
  );
};

/** First in, first out: items join at the back and leave from the front, in the order they came. */
export const dsQueue: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const pitch = 30;
  const right = 176;
  const moves = laneStory(script, ["pushBack", "pushBack", "pushBack", "popFront", "pushBack", "popFront", "pushBack", "popFront"], (position) => right - position * pitch, (op) => (op === "pushBack" ? 8 : right + 52));
  return (
    <>
      {script.sheet()}
      {range(5).map((i) => box(right - i * pitch - 12, 64, 24, 24, { key: i, cls: "fl dashbox" }))}
      {moves.map(({ base, play }, i) => box(base.x - 11, 65, 22, 22, { key: i, cls: "fl lit", play }))}
    </>
  );
};

/** A double-ended queue accepts and gives up items at both ends, so either end can grow or shrink. */
export const dsDeque: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const pitch = 28;
  const moves = laneStory(script, ["pushBack", "pushFront", "pushBack", "pushFront", "popBack", "popFront", "pushFront", "popBack"], (position, length) => 120 + (position - (length - 1) / 2) * pitch, (op) => (op.endsWith("Back") ? 228 : 12));
  return (
    <>
      {script.sheet()}
      {line(20, 62, 220, 62, { cls: "ln faint" })}
      {line(20, 88, 220, 88, { cls: "ln faint" })}
      {moves.map(({ base, play }, i) => box(base.x - 11, 64, 22, 22, { key: i, cls: "fl lit", play }))}
    </>
  );
};

/** A fixed circle of slots with a read and a write position that chase each other round, reusing space the reader has freed. */
export const dsRingBuffer: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const slots = 8;
  const writes = 11;
  const lag = 3;
  const at = (turn: number, radius: number) => ({ x: 120 + Math.cos(turn * Math.PI * 2 - Math.PI / 2) * radius, y: 76 + Math.sin(turn * Math.PI * 2 - Math.PI / 2) * radius });
  const written = (k: number) => beat(k, writes, 0.06, 0.84);
  const read = (k: number) => (k + lag < writes ? written(k + lag) : 0.9);
  return (
    <>
      {script.sheet()}
      {range(slots).map((s) => disc(at(s / slots, 40).x, at(s / slots, 40).y, 11, { key: s }))}
      {range(writes).map((k) => disc(at((k % slots) / slots, 40).x, at((k % slots) / slots, 40).y, 11, { key: k, cls: "fl lit", play: script.play(during(written(k), read(k), 0.02), { rest: 0.3 }) }))}
      {disc(at(0, 58).x, at(0, 58).y, 5, { cls: "hot", play: script.play(way(range(writes).map((k): Way => [at((k % slots) / slots, 58).x, at((k % slots) / slots, 58).y, written(k)]))) })}
      {disc(at(0, 22).x, at(0, 22).y, 4, { cls: "fl", play: script.play(way(range(writes).map((k): Way => [at((k % slots) / slots, 22).x, at((k % slots) / slots, 22).y, read(k)]))) })}
    </>
  );
};

const pointRight = (x: number, y: number) => `M${x - 7} ${y - 4} L${x} ${y} L${x - 7} ${y + 4} Z`;
const pointLeft = (x: number, y: number) => `M${x + 7} ${y - 4} L${x} ${y} L${x + 7} ${y + 4} Z`;

/** Reversing a linked list flips each pointer in place, one node at a time, with no new nodes. */
export const dsListReverse: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const count = int(4, 5);
  const xs = spread(count, 30, 210);
  const flipAt = (i: number) => beat(i, count, 0.14, 0.82);
  return (
    <>
      {script.sheet()}
      {range(count - 1).map((i) => {
        return <g key={i}>
          {line(xs[i] + 15, 75, xs[i + 1] - 15, 75, { cls: "ln" })}
          {outline(pointRight(xs[i + 1] - 15, 75), { cls: "hot", play: script.play(until(flipAt(i))) })}
          {outline(pointLeft(xs[i] + 15, 75), { cls: "hot", play: script.play(staysFrom(flipAt(i))) })}
        </g>;
      })}
      {xs.map((x, i) => box(x - 14, 62, 28, 26, { key: i, cls: "fl lit" }))}
      {disc(xs[0], 50, 4, { cls: "hot", play: script.play(way(xs.map((x, i): Way => [x, 50, i === 0 ? 0.08 : flipAt(i - 1)]))) })}
    </>
  );
};

/** A slow and a fast pointer walk the list together; if there is a loop the fast one laps the slow one and they meet. */
export const dsListCycle: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const tail = 3;
  const loop = int(5, 6);
  const centre = { x: 172, y: 76 };
  const radius = 32;
  const nodes = [
    ...range(tail).map((i) => ({ x: 30 + i * 28, y: 76 })),
    ...range(loop).map((j) => ({ x: centre.x - Math.cos((j / loop) * Math.PI * 2) * radius, y: centre.y - Math.sin((j / loop) * Math.PI * 2) * radius })),
  ];
  const next = (i: number) => (i + 1 < nodes.length ? i + 1 : tail);
  let slow = 0;
  let fast = 0;
  const slowRoute = [0];
  const fastRoute = [0];
  for (let guard = 0; guard < 40; guard++) {
    slow = next(slow);
    fast = next(next(fast));
    slowRoute.push(slow);
    fastRoute.push(fast);
    if (slow === fast) break;
  }
  const time = (k: number) => beat(k, slowRoute.length - 1, 0.1, 0.84);
  const route = (indexes: number[]): Way[] => indexes.map((n, k) => [nodes[n].x, nodes[n].y + (indexes === slowRoute ? 11 : -11), time(k)]);
  const meeting = nodes[slow];
  return (
    <>
      {script.sheet()}
      {line(nodes[0].x, nodes[0].y, nodes[tail].x, nodes[tail].y, { cls: "ln faint" })}
      {disc(centre.x, centre.y, radius, { cls: "ln faint" })}
      {nodes.map((n, i) => disc(n.x, n.y, 6, { key: i, cls: "fl lit" }))}
      {disc(nodes[0].x, nodes[0].y + 11, 4, { cls: "fl", play: script.play(way(route(slowRoute))) })}
      {disc(nodes[0].x, nodes[0].y - 11, 4, { cls: "hot", play: script.play(way(route(fastRoute))) })}
      {disc(meeting.x, meeting.y, 11, { cls: "ln", play: script.play(glow(0.88, 0.97), { rest: 0.9 }) })}
    </>
  );
};

/** When a growable array is full it allocates a bigger one, copies everything across, and carries on appending. */
export const dsDynamicArray: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const small = 4;
  const big = 8;
  const move = 0.46;
  const extra = int(2, 3);
  const smallCell = (i: number) => 20 + i * 48;
  const bigCell = (i: number) => 20 + i * 24;
  return (
    <>
      {script.sheet()}
      {range(small).map((i) => box(smallCell(i), 40, 44, 24, { key: i, cls: "fl", play: script.play(until(move + 0.12)) }))}
      {range(big).map((i) => box(bigCell(i), 90, 20, 24, { key: i, cls: "fl dashbox", play: script.play(staysFrom(move - 0.06), { rest: 0.9 }) }))}
      {range(small).map((i) => box(smallCell(i) + 14, 44, 16, 16, { key: i, cls: "fl lit", play: script.play(way([[smallCell(i) + 14, 44, beat(i, small, 0.06, 0.34)], [smallCell(i) + 14, 44, move], [bigCell(i) + 2, 94, move + 0.12]])) }))}
      {range(extra).map((k) => box(bigCell(small + k) + 2, 94, 16, 16, { key: k, cls: "hot", play: script.play(pop(0.66 + k * 0.08), { rest: 0.9 }) }))}
    </>
  );
};

/** A range scan descends once to the first leaf, then follows the links from leaf to leaf without climbing back up. */
export const dsBplusScan: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const leaves = 4;
  const xs = spread(leaves, 24, 216);
  const start = int(0, 1);
  const finish = start + 2;
  const stepAt = (i: number) => 0.4 + (i - start) * 0.16;
  return (
    <>
      {script.sheet()}
      {box(88, 26, 64, 20, { cls: "fl lit" })}
      {xs.map((x, i) => line(120, 46, x, 84, { key: i, cls: "ln faint" }))}
      {xs.map((x, i) => <g key={i}>{box(x - 22, 84, 44, 24)}{range(3).map((c) => box(x - 17 + c * 12, 90, 10, 12, { key: c }))}</g>)}
      {range(leaves - 1).map((i) => line(xs[i] + 22, 96, xs[i + 1] - 22, 96, { key: i, cls: "ln wide" }))}
      {range(finish - start + 1).map((k) => box(xs[start + k] - 22, 84, 44, 24, { key: k, cls: "band", play: script.play(during(stepAt(start + k) - 0.04, 0.93, 0.03), { rest: 0.9 }) }))}
      {disc(120, 36, 4.5, { cls: "hot", play: script.play(way([[120, 36, 0.1], [xs[start], 70, 0.3], ...range(finish - start + 1).map((k): Way => [xs[start + k], 96, stepAt(start + k)])])) })}
    </>
  );
};

/** Two red children under a black parent are both repainted black while the parent turns red, fixing an insert without any rotation. */
export const dsRedBlack: MotifDraw = ({ float }) => {
  const script = new Script(float(9, 12));
  const swap = 0.5;
  const spots = { g: [120, 34], p: [76, 72], u: [164, 72], x: [48, 110] };
  const red = (key: keyof typeof spots, when: "before" | "after") => disc(spots[key][0], spots[key][1], 11, { key: `${key}${when}`, cls: "fl", play: script.play(when === "before" ? until(swap) : staysFrom(swap + 0.04), { rest: when === "after" ? 0.9 : 0.2 }) });
  const black = (key: keyof typeof spots, when: "before" | "after") => disc(spots[key][0], spots[key][1], 11, { key: `${key}${when}`, cls: "hot", play: script.play(when === "before" ? until(swap) : staysFrom(swap + 0.04), { rest: when === "after" ? 0.9 : 0.2 }) });
  return (
    <>
      {script.sheet()}
      {line(120, 34, 76, 72)}
      {line(120, 34, 164, 72)}
      {line(76, 72, 48, 110)}
      {line(76, 72, 104, 110, { cls: "ln faint" })}
      {black("g", "before")}
      {red("g", "after")}
      {red("p", "before")}
      {black("p", "after")}
      {red("u", "before")}
      {black("u", "after")}
      {disc(48, 110, 11, { cls: "fl", play: script.play(pop(0.14)) })}
      {disc(120, 34, 15, { cls: "ln", play: script.play(glow(swap - 0.03, swap + 0.1), { rest: 0.1 }) })}
    </>
  );
};

/** Reading a node rotates it up to the root, so recently used keys stay near the top and the path to them shortens. */
export const dsSplay: MotifDraw = ({ pick, float }) => {
  const script = new Script(float(9, 12));
  const mirror = pick([1, -1]);
  const flip = (x: number, y: number): [number, number] => [120 + (x - 120) * mirror, y];
  const before = { r: flip(150, 32), a: flip(112, 66), t: flip(74, 100) };
  const after = { t: flip(110, 32), a: flip(146, 66), r: flip(182, 100) };
  const go = (from: number[], to: number[]): Way[] => [[from[0], from[1], 0.06], [from[0], from[1], 0.4], [to[0], to[1], 0.6]];
  const edge = (a: number[], b: number[], play: Stop[]) => line(a[0], a[1], b[0], b[1], { play: script.play(play, { rest: 0.9 }) });
  return (
    <>
      {script.sheet()}
      {edge(before.r, before.a, until(0.44))}
      {edge(before.a, before.t, until(0.44))}
      {edge(after.t, after.a, staysFrom(0.56))}
      {edge(after.a, after.r, staysFrom(0.56))}
      {disc(before.r[0], before.r[1], 10, { cls: "fl", play: script.play(way(go(before.r, after.r))) })}
      {disc(before.a[0], before.a[1], 10, { cls: "fl", play: script.play(way(go(before.a, after.a))) })}
      {disc(before.t[0], before.t[1], 10, { cls: "fl lit", play: script.play(way(go(before.t, after.t))) })}
      {disc(before.t[0], before.t[1], 4, { cls: "hot", play: script.play(way(go(before.t, after.t))) })}
    </>
  );
};

/** Keys keep a search-tree order from left to right while random priorities keep the shape balanced from top to bottom. */
export const dsTreap: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const count = int(7, 9);
  const priorities = range(count).map(() => float(0, 1));
  type Placed = { index: number; depth: number; parent: number };
  const placed: Placed[] = [];
  const build = (from: number, to: number, depth: number, parent: number) => {
    if (from > to) return;
    let top = from;
    for (let i = from; i <= to; i++) if (priorities[i] > priorities[top]) top = i;
    placed.push({ index: top, depth, parent });
    build(from, top - 1, depth + 1, top);
    build(top + 1, to, depth + 1, top);
  };
  build(0, count - 1, 0, -1);
  const xs = spread(count, 24, 216);
  const deepest = Math.max(...placed.map((p) => p.depth));
  const y = (depth: number) => 30 + depth * Math.min(24, 80 / Math.max(1, deepest));
  return (
    <>
      {script.sheet()}
      {placed.map(({ index, depth, parent }, k) => {
        const t = beat(k, placed.length, 0.08, 0.8);
        return <g key={index}>
          {parent >= 0 && line(xs[parent], y(placed.find((p) => p.index === parent)?.depth ?? 0), xs[index], y(depth), { play: script.play(staysFrom(t), { rest: 0.9 }) })}
          {disc(xs[index], y(depth), 7, { cls: "fl lit", play: script.play(pop(t), { rest: 0.9 }) })}
          {box(xs[index] - 2.5, 124 - priorities[index] * 18, 5, 2 + priorities[index] * 18, { cls: "hot", play: script.play(pop(t), { rest: 0.9 }) })}
        </g>;
      })}
    </>
  );
};

/** Each slot of a Fenwick tree totals a range sized by its lowest set bit, so a prefix sum visits only a few of them. */
export const dsFenwick: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const size = 8;
  const pitch = 24;
  const left = (240 - size * pitch) / 2;
  const x = (i: number) => left + (i - 1) * pitch;
  const low = (i: number) => i & -i;
  const level = (i: number) => Math.log2(low(i));
  const query = int(5, 7);
  const visited: number[] = [];
  for (let i = query; i > 0; i -= low(i)) visited.push(i);
  return (
    <>
      {script.sheet()}
      {range(size).map((k) => box(x(k + 1) + 1, 26, pitch - 2, 22, { key: k }))}
      {range(size).map((k) => box(x(k + 1 - low(k + 1) + 1) + 1, 58 + level(k + 1) * 17, low(k + 1) * pitch - 2, 12, { key: k, cls: "fl dashbox" }))}
      {visited.map((i, v) => box(x(i - low(i) + 1) + 1, 58 + level(i) * 17, low(i) * pitch - 2, 12, { key: i, cls: "fl lit", play: script.play(during(beat(v, visited.length, 0.2, 0.7), 0.93, 0.03), { rest: 0.9 }) }))}
      {disc(x(query) + pitch / 2, 38, 5, { cls: "hot" })}
    </>
  );
};

/** Each split cuts the points in half along alternating axes, so a nearest-neighbour search can skip whole regions. */
export const dsKdTree: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const area = { x0: 36, y0: 28, x1: 204, y1: 122 };
  const points = range(9).map(() => ({ x: float(area.x0 + 10, area.x1 - 10), y: float(area.y0 + 10, area.y1 - 10) }));
  const cuts: Array<{ vertical: boolean; at: number; from: number; to: number; depth: number }> = [];
  const split = (items: typeof points, box0: typeof area, depth: number) => {
    if (items.length < 2 || depth > 3) return;
    const vertical = depth % 2 === 0;
    const sorted = [...items].sort((a, b) => (vertical ? a.x - b.x : a.y - b.y));
    const mid = sorted[Math.floor(sorted.length / 2)];
    const at = vertical ? mid.x : mid.y;
    cuts.push({ vertical, at, from: vertical ? box0.y0 : box0.x0, to: vertical ? box0.y1 : box0.x1, depth });
    const low = sorted.filter((p) => (vertical ? p.x < at : p.y < at));
    const high = sorted.filter((p) => (vertical ? p.x >= at : p.y >= at));
    split(low, vertical ? { ...box0, x1: at } : { ...box0, y1: at }, depth + 1);
    split(high.filter((p) => p !== mid), vertical ? { ...box0, x0: at } : { ...box0, y0: at }, depth + 1);
  };
  split(points, area, 0);
  const query = { x: float(area.x0 + 20, area.x1 - 20), y: float(area.y0 + 20, area.y1 - 20) };
  const near = points.reduce((best, p) => (Math.hypot(p.x - query.x, p.y - query.y) < Math.hypot(best.x - query.x, best.y - query.y) ? p : best));
  const radius = Math.hypot(near.x - query.x, near.y - query.y);
  return (
    <>
      {script.sheet()}
      {box(area.x0, area.y0, area.x1 - area.x0, area.y1 - area.y0, { cls: "fl dashbox" })}
      {cuts.map((c, i) => (c.vertical ? line(c.at, c.from, c.at, c.to, { key: i, cls: "ln", play: script.play(staysFrom(beat(i, cuts.length, 0.08, 0.5)), { rest: 0.9 }) }) : line(c.from, c.at, c.to, c.at, { key: i, cls: "ln", play: script.play(staysFrom(beat(i, cuts.length, 0.08, 0.5)), { rest: 0.9 }) })))}
      {points.map((p, i) => disc(p.x, p.y, 3.2, { key: i, cls: "fl lit" }))}
      {disc(query.x, query.y, radius, { cls: "ln dash", play: script.play([{ at: 0, o: 0, sx: 0.1, sy: 0.1 }, { at: 0.58, o: 0, sx: 0.1, sy: 0.1 }, { at: 0.76, o: 1, sx: 1, sy: 1 }, { at: 0.93, o: 1 }, { at: 0.97, o: 0 }], { rest: 0.9 }) })}
      {disc(query.x, query.y, 4.5, { cls: "hot", play: script.play(staysFrom(0.54), { rest: 0.9 }) })}
      {disc(near.x, near.y, 6, { cls: "hot", play: script.play(glow(0.76, 0.93), { rest: 0.9 }) })}
    </>
  );
};

/** A square region splits into four as soon as it holds more than one point, so crowded areas get finer cells. */
export const dsQuadtree: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const area = { x: 66, y: 28, size: 108 };
  const count = 8;
  const points = range(count).map(() => ({ x: area.x + float(6, area.size - 6), y: area.y + float(6, area.size - 6) }));
  type Cell = { x: number; y: number; size: number; held: number; depth: number };
  const leaves: Cell[] = [{ ...area, held: -1, depth: 0 }];
  const splits: Array<{ x: number; y: number; size: number; at: number }> = [];
  const contains = (cell: Cell, index: number) => points[index].x >= cell.x && points[index].x < cell.x + cell.size && points[index].y >= cell.y && points[index].y < cell.y + cell.size;
  points.forEach((_, index) => {
    const at = beat(index, count, 0.08, 0.84);
    let cell = leaves.find((leaf) => contains(leaf, index)) as Cell;
    while (cell.held >= 0 && cell.depth < 5) {
      const resident = cell.held;
      const half = cell.size / 2;
      splits.push({ x: cell.x, y: cell.y, size: cell.size, at });
      const children = range(4).map((q): Cell => ({ x: cell.x + (q % 2) * half, y: cell.y + Math.floor(q / 2) * half, size: half, held: -1, depth: cell.depth + 1 }));
      leaves.splice(leaves.indexOf(cell), 1, ...children);
      const home = children.find((child) => contains(child, resident)) as Cell;
      home.held = resident;
      cell = children.find((child) => contains(child, index)) as Cell;
    }
    if (cell.held < 0) cell.held = index;
  });
  return (
    <>
      {script.sheet()}
      {box(area.x, area.y, area.size, area.size, { cls: "fl dashbox" })}
      {splits.map((s, i) => <g key={i}>{line(s.x + s.size / 2, s.y, s.x + s.size / 2, s.y + s.size, { cls: "ln faint", play: script.play(staysFrom(s.at), { rest: 0.9 }) })}{line(s.x, s.y + s.size / 2, s.x + s.size, s.y + s.size / 2, { cls: "ln faint", play: script.play(staysFrom(s.at), { rest: 0.9 }) })}</g>)}
      {points.map((p, k) => disc(p.x, p.y, 3.4, { key: k, cls: "hot", play: script.play(pop(beat(k, count, 0.08, 0.84)), { rest: 0.9 }) }))}
    </>
  );
};

/** Joining two long strings just creates a parent node above them, so no characters are copied; an index descends by the left weight. */
export const dsRope: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const widths = [int(34, 50), int(44, 60), int(30, 44)];
  const total = widths.reduce((sum, w) => sum + w + 8, 0);
  const lefts = widths.map((_, i) => (240 - total) / 2 + widths.slice(0, i).reduce((sum, w) => sum + w + 8, 0));
  const centres = widths.map((w, i) => lefts[i] + w / 2);
  const joinOne = { x: (centres[0] + centres[1]) / 2, y: 68 };
  const joinRoot = { x: (joinOne.x + centres[2]) / 2, y: 38 };
  return (
    <>
      {script.sheet()}
      {widths.map((w, i) => box(lefts[i], 100, w, 22, { key: i, cls: "fl lit", play: script.play(pop(0.06 + i * 0.05), { rest: 0.9 }) }))}
      {line(joinOne.x, joinOne.y, centres[0], 100, { play: script.play(staysFrom(0.3), { rest: 0.9 }) })}
      {line(joinOne.x, joinOne.y, centres[1], 100, { play: script.play(staysFrom(0.3), { rest: 0.9 }) })}
      {disc(joinOne.x, joinOne.y, 8, { cls: "fl", play: script.play(pop(0.3), { rest: 0.9 }) })}
      {line(joinRoot.x, joinRoot.y, joinOne.x, joinOne.y, { play: script.play(staysFrom(0.5), { rest: 0.9 }) })}
      {line(joinRoot.x, joinRoot.y, centres[2], 100, { play: script.play(staysFrom(0.5), { rest: 0.9 }) })}
      {disc(joinRoot.x, joinRoot.y, 9, { cls: "fl lit", play: script.play(pop(0.5), { rest: 0.9 }) })}
      {disc(joinRoot.x, joinRoot.y, 4, { cls: "hot", play: script.play(way([[joinRoot.x, joinRoot.y, 0.68], [joinOne.x, joinOne.y, 0.76], [centres[1], 100, 0.84]])) })}
    </>
  );
};

/** The same graph as a grid: each edge lights one cell at its row and column, and twice if the edge runs both ways. */
export const dsAdjacencyMatrix: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const nodes = 5;
  const ring = range(nodes).map((i) => ({ x: 56 + Math.cos((i / nodes) * Math.PI * 2 - Math.PI / 2) * 32, y: 76 + Math.sin((i / nodes) * Math.PI * 2 - Math.PI / 2) * 32 }));
  const edges: Array<[number, number]> = [];
  for (let a = 0; a < nodes; a++) for (let b = a + 1; b < nodes; b++) if (int(0, 2) === 0 || b === a + 1) edges.push([a, b]);
  const pitch = 17;
  const gx = 120;
  const gy = 33;
  return (
    <>
      {script.sheet()}
      {range(nodes * nodes).map((i) => box(gx + (i % nodes) * pitch, gy + Math.floor(i / nodes) * pitch, pitch - 2, pitch - 2, { key: i }))}
      {edges.map(([a, b], k) => {
        const t = beat(k, edges.length, 0.08, 0.84);
        return <g key={k}>
          {line(ring[a].x, ring[a].y, ring[b].x, ring[b].y, { cls: "ln", play: script.play(staysFrom(t), { rest: 0.9 }) })}
          {box(gx + b * pitch, gy + a * pitch, pitch - 2, pitch - 2, { cls: "fl lit", play: script.play(pop(t), { rest: 0.9 }) })}
          {box(gx + a * pitch, gy + b * pitch, pitch - 2, pitch - 2, { cls: "fl lit", play: script.play(pop(t), { rest: 0.9 }) })}
        </g>;
      })}
      {ring.map((n, i) => disc(n.x, n.y, 7, { key: i, cls: "fl lit" }))}
    </>
  );
};

/** A stack that only keeps falling heights answers "what is the next taller one?" for every bar in a single pass. */
export const dsMonotonicStack: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const count = 8;
  const xs = spread(count, 26, 214);
  const heights = range(count).map(() => int(2, 9) * 8);
  const onStack: number[] = [];
  const arcs: Array<{ from: number; to: number }> = [];
  const live = range(count).map(() => ({ from: 0, to: 0.93 }));
  range(count).forEach((i) => {
    while (onStack.length && heights[onStack[onStack.length - 1]] < heights[i]) {
      const popped = onStack.pop() as number;
      arcs.push({ from: popped, to: i });
      live[popped].to = beat(i, count, 0.06, 0.86);
    }
    onStack.push(i);
    live[i].from = beat(i, count, 0.06, 0.86);
  });
  return (
    <>
      {script.sheet()}
      {line(18, 120, 222, 120, { cls: "ln faint" })}
      {xs.map((x, i) => box(x - 8, 120 - heights[i], 16, heights[i], { key: i }))}
      {live.map(({ from, to }, i) => disc(xs[i], 120 - heights[i] - 10, 3.4, { key: i, cls: "hot", play: script.play(during(from, to, 0.02), { rest: 0.9 }) }))}
      {arcs.map(({ from, to }, k) => outline(`M${xs[from]} ${120 - heights[from] - 18} Q${(xs[from] + xs[to]) / 2} ${28 + k} ${xs[to] - 3} ${120 - heights[to] - 12}`, { key: k, cls: "ln dash", play: script.play(staysFrom(beat(to, count, 0.06, 0.86)), { rest: 0.9 }) }))}
    </>
  );
};

/** Updating a persistent tree copies only the path from the root to the changed leaf; everything else is shared with the old version. */
export const dsPersistentTree: MotifDraw = ({ pick, float }) => {
  const script = new Script(float(10, 13));
  const mirror = pick([1, -1]);
  const px = (x: number) => 120 + (x - 120) * mirror;
  const leaves = [px(34), px(68), px(102), px(136)];
  const mids = [px(51), px(119)];
  const root = px(85);
  const copy = { leaf: px(190), mid: px(170), root: px(190) };
  const changed = 3;
  const t = 0.42;
  return (
    <>
      {script.sheet()}
      {line(root, 44, mids[0], 76)}
      {line(root, 44, mids[1], 76)}
      {mids.map((m, i) => <g key={i}>{line(m, 76, leaves[i * 2], 108)}{line(m, 76, leaves[i * 2 + 1], 108)}</g>)}
      {[...leaves.map((x, i) => ({ x, y: 108, old: i === changed })), ...mids.map((x, i) => ({ x, y: 76, old: i === 1 })), { x: root, y: 44, old: true }].map(({ x, y, old }, i) => disc(x, y, 7, { key: i, cls: old ? "fl" : "fl lit" }))}
      {line(copy.root, 44, copy.mid, 76, { play: script.play(staysFrom(t + 0.1), { rest: 0.9 }) })}
      {line(copy.root, 44, mids[0], 76, { cls: "ln dash", play: script.play(staysFrom(t + 0.14), { rest: 0.9 }) })}
      {line(copy.mid, 76, copy.leaf, 108, { play: script.play(staysFrom(t + 0.06), { rest: 0.9 }) })}
      {line(copy.mid, 76, leaves[2], 108, { cls: "ln dash", play: script.play(staysFrom(t + 0.1), { rest: 0.9 }) })}
      {disc(copy.leaf, 108, 7, { cls: "hot", play: script.play(pop(t), { rest: 0.9 }) })}
      {disc(copy.mid, 76, 7, { cls: "hot", play: script.play(pop(t + 0.08), { rest: 0.9 }) })}
      {disc(copy.root, 44, 7, { cls: "hot", play: script.play(pop(t + 0.16), { rest: 0.9 }) })}
    </>
  );
};

/** Whole sets are combined a word at a time: one sweep over two bit rows gives their union, then their intersection. */
export const dsBitset: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const bits = 14;
  const pitch = 15;
  const left = (240 - bits * pitch) / 2;
  const x = (i: number) => left + i * pitch;
  const a = range(bits).map(() => int(0, 1) === 1);
  const b = range(bits).map(() => int(0, 1) === 1);
  const flip = 0.5;
  const row = (y: number, on: boolean[], keyPrefix: string) => on.map((v, i) => box(x(i) + 1, y, pitch - 2, 16, { key: `${keyPrefix}${i}`, cls: v ? "fl lit" : "fl" }));
  const result = (op: (p: boolean, q: boolean) => boolean, from: number, to: number, tag: string) => range(bits).map((i) => op(a[i], b[i]) && box(x(i) + 1, 100, pitch - 2, 16, { key: `${tag}${i}`, cls: "hot", play: script.play(during(from + (i / bits) * 0.2, to, 0.02), { rest: tag === "or" ? 0.3 : 0.9 }) }));
  return (
    <>
      {script.sheet()}
      {row(30, a, "a")}
      {row(56, b, "b")}
      {row(100, range(bits).map(() => false), "r")}
      {result((p, q) => p || q, 0.1, flip, "or")}
      {result((p, q) => p && q, flip + 0.04, 0.93, "and")}
      {box(x(0), 24, pitch, 98, { cls: "band", play: script.play([{ at: 0, o: 0 }, { at: 0.1, o: 1, x: 0 }, { at: 0.3, o: 1, x: wideTravel((bits - 1) * pitch) }, { at: 0.33, o: 0, x: wideTravel((bits - 1) * pitch) }, { at: flip + 0.04, o: 0 }, { at: flip + 0.06, o: 1, x: 0 }, { at: flip + 0.26, o: 1, x: wideTravel((bits - 1) * pitch) }, { at: flip + 0.29, o: 0, x: wideTravel((bits - 1) * pitch) }], { rest: 0.1 }) })}
    </>
  );
};

/** Merging two binomial trees of equal size links one root under the other, exactly like carrying in binary addition. */
export const dsBinomialHeap: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const stages: Record<string, number[][]> = {
    n1: [[44, 75], [68, 50], [112, 36]],
    n2: [[92, 75], [68, 92], [72, 76]],
    n3: [[148, 75], [172, 50], [152, 76]],
    n4: [[196, 75], [172, 92], [152, 116]],
  };
  const when = [0.3, 0.62];
  const stop = (key: string): Way[] => [[stages[key][0][0], stages[key][0][1], 0.06], [stages[key][0][0], stages[key][0][1], when[0] - 0.08], [stages[key][1][0], stages[key][1][1], when[0]], [stages[key][1][0], stages[key][1][1], when[1] - 0.08], [stages[key][2][0], stages[key][2][1], when[1]]];
  const link = (key: string, from: string, at: number, spot: number) => line(stages[from][spot][0], stages[from][spot][1], stages[key][spot][0], stages[key][spot][1], { play: script.play(staysFrom(at)) });
  return (
    <>
      {script.sheet()}
      {link("n2", "n1", when[0] + 0.02, 1)}
      {link("n4", "n3", when[0] + 0.02, 1)}
      {line(stages.n1[2][0], stages.n1[2][1], stages.n2[2][0], stages.n2[2][1], { play: script.play(staysFrom(when[1] + 0.02)) })}
      {line(stages.n1[2][0], stages.n1[2][1], stages.n3[2][0], stages.n3[2][1], { play: script.play(staysFrom(when[1] + 0.02)) })}
      {line(stages.n3[2][0], stages.n3[2][1], stages.n4[2][0], stages.n4[2][1], { play: script.play(staysFrom(when[1] + 0.02)) })}
      {Object.keys(stages).map((key) => disc(stages[key][0][0], stages[key][0][1], 9, { key, cls: key === "n1" ? "fl lit" : "fl", play: script.play(way(stop(key))) }))}
    </>
  );
};

/** A table of blocks twice as wide at each row lets any range be answered with two overlapping blocks, in constant time. */
export const dsSparseTable: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const size = 8;
  const pitch = 24;
  const left = (240 - size * pitch) / 2;
  const x = (i: number) => left + i * pitch;
  const from = int(0, 2);
  const to = from + int(4, 5);
  const span = to - from + 1;
  const level = Math.floor(Math.log2(span));
  const block = 2 ** level;
  const blocks = [from, to - block + 1];
  return (
    <>
      {script.sheet()}
      {range(size).map((i) => box(x(i) + 1, 26, pitch - 2, 20, { key: i }))}
      {range(4).flatMap((lv) => range(size - 2 ** lv + 1).map((i) => box(x(i) + 3, 54 + lv * 16, 2 ** lv * pitch - 6, 10, { key: `${lv}-${i}`, cls: "fl dashbox" })))}
      {range(span).map((i) => box(x(from + i) + 1, 26, pitch - 2, 20, { key: i, cls: "band", play: script.play(glow(0.14, 0.93), { rest: 0.9 }) }))}
      {blocks.map((start, k) => box(x(start) + 3, 54 + level * 16, block * pitch - 6, 10, { key: k, cls: "fl lit", play: script.play(glow(0.34 + k * 0.16, 0.93), { rest: 0.9 }) }))}
    </>
  );
};
