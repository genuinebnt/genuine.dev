import { range, type MotifDraw } from "./draw";
import { Script, during, staysFrom } from "./script";
import { beat, box, disc, glow, line, outline, pop, spread, until, way, type Way } from "./story";

/** Where two branches meet, a phi node picks the value from whichever branch actually ran. */
export const cmpSsaPhi: MotifDraw = ({ pick, float }) => {
  const script = new Script(float(9, 12));
  const side = pick([0, 1]);
  const branch = [{ x: 62, y: 76 }, { x: 178, y: 76 }];
  const entry = { x: 120, y: 34 };
  const merge = { x: 120, y: 114 };
  return (
    <>
      {script.sheet()}
      {branch.map((b, i) => <g key={i}>{line(entry.x, entry.y + 10, b.x, b.y - 12)}{line(b.x, b.y + 12, merge.x + (i ? 8 : -8), merge.y - 12)}</g>)}
      {box(entry.x - 22, entry.y - 10, 44, 20, { cls: "fl lit" })}
      {branch.map((b, i) => box(b.x - 26, b.y - 12, 52, 24, { key: i }))}
      {branch.map((b, i) => disc(b.x, b.y, 5, { key: i, cls: i ? "hot" : "fl lit" }))}
      {box(merge.x - 36, merge.y - 12, 72, 24, { cls: "fl lit" })}
      {disc(merge.x, merge.y, 7, { cls: "fl" })}
      {line(branch[side].x, branch[side].y + 12, merge.x + (side ? 8 : -8), merge.y - 12, { cls: "ln wide hot", play: script.play(glow(0.5, 0.93), { rest: 0.9 }) })}
      {disc(merge.x, merge.y, 4, { cls: side ? "hot" : "fl lit", play: script.play(glow(0.6, 0.93), { rest: 0.9 }) })}
      {disc(entry.x, entry.y, 4, { cls: "hot", play: script.play(way([[entry.x, entry.y, 0.06], [branch[side].x, branch[side].y, 0.32], [merge.x, merge.y, 0.56]], 0.6)) })}
    </>
  );
};

/** Unrolling repeats the loop body so the counter is tested once per several iterations instead of once per iteration. */
export const cmpLoopUnroll: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const copies = int(3, 4);
  const xs = spread(copies, 60, 210);
  const laps = range(copies);
  return (
    <>
      {script.sheet()}
      {box(32, 28, 40, 26, { cls: "fl lit" })}
      {outline("M72 34 Q96 14 96 41 Q96 58 72 48", { cls: "ln" })}
      {disc(96, 41, 3, { cls: "ln" })}
      {disc(52, 41, 4, { cls: "hot", play: script.play(way([...laps.flatMap((k): Way[] => [[52, 41, 0.08 + k * 0.17], [96, 31, 0.14 + k * 0.17]]), [52, 41, 0.08 + copies * 0.17]], 0.86)) })}
      {xs.map((x, i) => box(x - 17, 88, 34, 26, { key: i, cls: "fl lit" }))}
      {range(copies - 1).map((i) => line(xs[i] + 17, 101, xs[i + 1] - 17, 101, { key: i }))}
      {disc(xs[0] - 28, 101, 4, { cls: "hot", play: script.play(way([[xs[0] - 28, 101, 0.08], [xs[copies - 1] + 24, 101, 0.08 + copies * 0.1]], 0.86)) })}
    </>
  );
};

/** A costly multiply by a power of two is swapped for a cheap shift that gives the same result. */
export const cmpStrengthReduction: MotifDraw = ({ float }) => {
  const script = new Script(float(9, 12));
  const swap = 0.46;
  return (
    <>
      {script.sheet()}
      {box(34, 40, 70, 70, { cls: "fl lit" })}
      {line(54, 60, 84, 90, { cls: "ln wide", play: script.play(until(swap)) })}
      {line(84, 60, 54, 90, { cls: "ln wide", play: script.play(until(swap)) })}
      {outline("M52 62 L72 75 L52 88", { cls: "ln wide", play: script.play(staysFrom(swap + 0.04), { rest: 0.9 }) })}
      {outline("M70 62 L90 75 L70 88", { cls: "ln wide", play: script.play(staysFrom(swap + 0.04), { rest: 0.9 }) })}
      {box(130, 52, 84, 12, { cls: "hot", play: script.play(until(swap)) })}
      {box(130, 86, 84, 12, { cls: "fl", play: script.play(staysFrom(swap + 0.04), { rest: 0.9 }) })}
      {box(130, 86, 32, 12, { cls: "hot", play: script.play(staysFrom(swap + 0.04), { rest: 0.9 }) })}
      {box(130, 52, 84, 12, { cls: "fl dashbox", play: script.play(staysFrom(swap + 0.04), { rest: 0.9 }) })}
    </>
  );
};

/** A sub-expression computed twice is recognised as the same, and both uses are pointed at one result. */
export const cmpCse: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const merge = 0.5;
  const left = { x: 76, y: 74 };
  const right = { x: 164, y: 74 };
  const root = { x: 120, y: 34 };
  const leaf = (cx: number, dx: number) => ({ x: cx + dx, y: 112 });
  return (
    <>
      {script.sheet()}
      {line(root.x, root.y, left.x, left.y)}
      {line(root.x, root.y, right.x, right.y, { play: script.play(until(merge)) })}
      {outline(`M${root.x} ${root.y} Q${root.x + 36} ${root.y + 36} ${left.x + 8} ${left.y + 4}`, { play: script.play(staysFrom(merge + 0.04), { rest: 0.9 }) })}
      {[-18, 18].map((d) => line(left.x, left.y, leaf(left.x, d).x, 112, { key: d }))}
      {[-18, 18].map((d) => line(right.x, right.y, leaf(right.x, d).x, 112, { key: d, play: script.play(until(merge)) }))}
      {disc(root.x, root.y, 10, { cls: "fl lit" })}
      {disc(left.x, left.y, 9, { cls: "fl lit" })}
      {[-18, 18].map((d) => disc(leaf(left.x, d).x, 112, 6, { key: d }))}
      {disc(right.x, right.y, 9, { cls: "fl lit", play: script.play(until(merge)) })}
      {[-18, 18].map((d) => disc(leaf(right.x, d).x, 112, 6, { key: d, play: script.play(until(merge)) }))}
      {disc(left.x, left.y, 14, { cls: "ln dash", play: script.play(glow(0.2, merge), { rest: 0.1 }) })}
      {disc(right.x, right.y, 14, { cls: "ln dash", play: script.play(glow(0.28, merge), { rest: 0.1 }) })}
    </>
  );
};

/** A calculation whose inputs never change inside a loop is lifted out and done once, before the loop starts. */
export const cmpLicm: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const lifted = int(0, 2);
  const rows = [76, 92, 108];
  const move = 0.5;
  return (
    <>
      {script.sheet()}
      {box(48, 62, 144, 62, { cls: "fl dashbox" })}
      {rows.map((y, i) => i !== lifted && box(62, y - 5, 64 + i * 14, 10, { key: i, cls: "fl lit" }))}
      {box(62, rows[lifted] - 5, 100, 10, { cls: "fl dashbox", play: script.play(staysFrom(move + 0.1), { rest: 0.9 }) })}
      {box(62, rows[lifted] - 5, 100, 10, { cls: "hot", play: script.play(way([[62, rows[lifted] - 5, 0.06], [62, rows[lifted] - 5, move - 0.04], [62, 32, move + 0.1]])) })}
      {outline("M176 74 Q204 74 204 93 Q204 112 176 112", { cls: "ln" })}
      {disc(176, 112, 3, { cls: "ln" })}
      {disc(176, 74, 4, { cls: "hot", play: script.play(way(range(3).flatMap((k): Way[] => [[176, 74, 0.1 + k * 0.22], [204, 93, 0.17 + k * 0.22], [176, 112, 0.24 + k * 0.22]]), 0.74)) })}
    </>
  );
};

/** Types start unknown and are solved by unification: what is known at the leaves flows up to settle every node. */
export const cmpTypeInference: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const nodes = [
    { x: 120, y: 34, level: 3, parent: -1 },
    { x: 80, y: 72, level: 2, parent: 0 },
    { x: 160, y: 72, level: 2, parent: 0 },
    { x: 56, y: 110, level: 0, parent: 1 },
    { x: 104, y: 110, level: 0, parent: 1 },
    { x: 140, y: 110, level: 0, parent: 2 },
    { x: 184, y: 110, level: 0, parent: 2 },
  ];
  const resolved = (level: number) => (level === 0 ? 0.05 : level === 2 ? 0.35 : 0.65);
  return (
    <>
      {script.sheet()}
      {nodes.map((n, i) => n.parent >= 0 && line(n.x, n.y, nodes[n.parent].x, nodes[n.parent].y, { key: i }))}
      {nodes.map((n, i) => (n.level === 0 ? disc(n.x, n.y, 8, { key: i, cls: "hot" }) : <g key={i}>{disc(n.x, n.y, 9, { cls: "fl dashbox", play: script.play(until(resolved(n.level))) })}{disc(n.x, n.y, 9, { cls: "hot", play: script.play(staysFrom(resolved(n.level) + 0.03), { rest: 0.9 }) })}</g>))}
      {nodes.map((n, i) => n.parent >= 0 && n.level < 3 && n.level !== 2 && line(n.x, n.y, nodes[n.parent].x, nodes[n.parent].y, { key: `f${i}`, cls: "ln wide hot", play: script.play(glow(0.2, 0.34), { rest: 0.1 }) }))}
      {nodes.map((n, i) => n.parent === 0 && line(n.x, n.y, nodes[0].x, nodes[0].y, { key: `g${i}`, cls: "ln wide hot", play: script.play(glow(0.5, 0.64), { rest: 0.1 }) }))}
    </>
  );
};

/** A name is looked up from the innermost scope outward, taking the first binding it finds. */
export const cmpSymbolScope: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const found = int(1, 2);
  const frames = [{ x: 20, y: 18, w: 200, h: 112 }, { x: 40, y: 42, w: 160, h: 76 }, { x: 62, y: 66, w: 116, h: 40 }];
  const slot = (level: number, i: number) => ({ x: frames[level].x + 12 + i * 26, y: frames[level].y + (level === 2 ? 16 : 8) });
  const hit = slot(found, 2);
  const path: Way[] = [[slot(2, 1).x, slot(2, 1).y + 4, 0.1], ...range(found).map((k): Way => [slot(2 - k - 1, 0).x + 4, slot(2 - k - 1, 0).y + 4, 0.28 + k * 0.2]), [hit.x, hit.y + 4, 0.28 + found * 0.2 + 0.1]];
  return (
    <>
      {script.sheet()}
      {frames.map((f, i) => box(f.x, f.y, f.w, f.h, { key: i, cls: i === 2 ? "fl lit" : "fl" }))}
      {frames.flatMap((_, level) => range(3).map((i) => disc(slot(level, i).x, slot(level, i).y + 4, 6, { key: `${level}-${i}`, cls: "fl" })))}
      {disc(hit.x, hit.y + 4, 6, { cls: "fl lit", play: script.play(glow(path[path.length - 1][2], 0.93), { rest: 0.9 }) })}
      {disc(path[0][0], path[0][1], 4, { cls: "hot", play: script.play(way(path)) })}
    </>
  );
};

/** A bytecode interpreter walks its instructions with a program counter while operands pile up on and drain from a stack. */
export const cmpBytecodeVm: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const ys = range(5).map((i) => 34 + i * 20);
  const times = range(5).map((i) => beat(i, 5, 0.1, 0.8));
  const level = (k: number) => 112 - k * 20;
  const item = (at: number, k: number, until: number | null, cls = "fl lit") => box(160, level(k), 48, 16, { cls, play: script.play(until === null ? staysFrom(at) : during(at, until, 0.02), { rest: 0.9 }) });
  return (
    <>
      {script.sheet()}
      {ys.map((y, i) => box(30, y - 6, 86 - i * 7, 12, { key: i }))}
      {line(150, 126, 218, 126, { cls: "ln wide" })}
      {item(times[0], 0, times[2])}
      {item(times[1], 1, times[2])}
      {item(times[2], 0, times[4], "hot")}
      {item(times[3], 1, times[4])}
      {item(times[4], 0, null, "hot")}
      {disc(20, ys[0], 4, { cls: "hot", play: script.play(way(ys.map((y, i): Way => [20, y, times[i]]))) })}
    </>
  );
};

/** A tail call reuses the current stack frame instead of adding another, so deep recursion runs in constant space. */
export const cmpTailCall: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const depth = int(4, 5);
  const level = (i: number) => 118 - i * 20;
  return (
    <>
      {script.sheet()}
      {line(30, 122, 100, 122, { cls: "ln wide" })}
      {line(140, 122, 210, 122, { cls: "ln wide" })}
      {range(depth).map((i) => box(36, level(i) - 14, 58, 16, { key: i, cls: "fl", play: script.play(pop(beat(i, depth, 0.1, 0.7)), { rest: 0.9 }) }))}
      {box(146, 104, 58, 16, { cls: "fl lit" })}
      {range(depth).map((i) => box(146, 104, 58, 16, { key: i, cls: "band", play: script.play([{ at: 0, o: 0 }, { at: beat(i, depth, 0.1, 0.7) - 0.01, o: 0 }, { at: beat(i, depth, 0.1, 0.7), o: 1, sx: 1.12, sy: 1.5 }, { at: beat(i, depth, 0.1, 0.7) + 0.06, o: 0 }], { rest: 0.1 }) }))}
      {disc(175, 112, 3.4, { cls: "hot", play: script.play(staysFrom(0.1), { rest: 0.9 }) })}
    </>
  );
};

/** A closure keeps the variables it uses alive after the function that created them has returned. */
export const cmpClosureCapture: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const gone = 0.52;
  return (
    <>
      {script.sheet()}
      {box(26, 36, 70, 78, { cls: "fl", play: script.play(until(gone)) })}
      {box(160, 36, 52, 26, { cls: "fl lit" })}
      {box(160, 86, 52, 28, { cls: "fl dashbox", play: script.play(staysFrom(0.3), { rest: 0.9 }) })}
      {line(186, 62, 186, 86, { cls: "ln", play: script.play(staysFrom(0.34), { rest: 0.9 }) })}
      {disc(61, 75, 8, { cls: "hot", play: script.play(way([[61, 75, 0.06], [61, 75, 0.2], [186, 100, 0.36]])) })}
      {disc(186, 49, 4, { cls: "hot", play: script.play(way([[186, 49, 0.66], [186, 100, 0.76], [186, 49, 0.88]], 0.9)) })}
    </>
  );
};

/** A parser shifts tokens onto a stack until the top forms a rule's right-hand side, then reduces them to one node. */
export const cmpShiftReduce: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const tokens = [60, 102, 144, 186];
  const stack = [48, 90, 132];
  const reduceAt = 0.64;
  return (
    <>
      {script.sheet()}
      {line(30, 80, 214, 80, { cls: "ln faint" })}
      {tokens.map((x, i) => i < 3 ? <g key={i}>{box(x - 17, 32, 34, 22, { cls: "fl lit", play: script.play(until(beat(i, 3, 0.1, 0.5))) })}{box(x - 17, 32, 34, 22, { cls: "fl lit", play: script.play(way([[x, 43, beat(i, 3, 0.1, 0.5)], [stack[i], 107, beat(i, 3, 0.1, 0.5) + 0.1]], reduceAt)) })}</g> : box(x - 17, 32, 34, 22, { key: i, cls: "fl" }))}
      {box(stack[0] - 17, 92, stack[2] - stack[0] + 34, 30, { cls: "fl lit", play: script.play(pop(reduceAt + 0.02), { rest: 0.9 }) })}
      {disc(stack[1], 107, 4, { cls: "hot", play: script.play(staysFrom(reduceAt + 0.04), { rest: 0.9 }) })}
    </>
  );
};

/** Each variable is live from its definition to its last use; a sweep along the code counts how many are live at once. */
export const cmpLiveRanges: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const count = 5;
  const left = 30;
  const right = 214;
  const ranges = range(count).map((i) => {
    const from = int(0, 5);
    return { from: left + from * 26, to: Math.min(right, left + (from + int(2, 5)) * 26), y: 38 + i * 18 };
  });
  const timeOf = (x: number) => 0.1 + ((x - left) / (right - left)) * 0.72;
  return (
    <>
      {script.sheet()}
      {ranges.map((r, i) => box(r.from, r.y - 5, r.to - r.from, 10, { key: i }))}
      {ranges.map((r, i) => box(r.from, r.y - 5, r.to - r.from, 10, { key: i, cls: "fl lit", play: script.play(during(timeOf(r.from), timeOf(r.to), 0.02), { rest: 0.4 }) }))}
      {line(left, 26, left, 126, { cls: "ln wide hot", play: script.play(way([[left, 26, 0.08], [right, 26, 0.84]])) })}
    </>
  );
};

/** The linker matches each unresolved reference in one object file to a definition in another and patches in the address. */
export const cmpLinker: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  return (
    <>
      {script.sheet()}
      {box(24, 28, 76, 64, { cls: "fl" })}
      {box(140, 28, 76, 64, { cls: "fl" })}
      {box(34, 38, 56, 12, { cls: "fl lit" })}
      {box(34, 56, 56, 12, { cls: "fl dashbox" })}
      {box(34, 56, 56, 12, { cls: "hot", play: script.play(staysFrom(0.5), { rest: 0.9 }) })}
      {box(150, 38, 56, 12, { cls: "fl lit" })}
      {box(150, 56, 56, 12, { cls: "fl lit" })}
      {outline("M90 62 Q120 20 150 62", { cls: "ln dash", play: script.play(during(0.24, 0.62, 0.03), { rest: 0.3 }) })}
      {box(24, 106, 76, 18, { cls: "fl lit", play: script.play(pop(0.7), { rest: 0.9 }) })}
      {box(140, 106, 76, 18, { cls: "fl lit", play: script.play(pop(0.76), { rest: 0.9 }) })}
    </>
  );
};

/** Two objects that point at each other keep their counts above zero even after everything else lets go of them. */
export const cmpRefcountCycle: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const dropped = 0.4;
  const a = { x: 108, y: 56 };
  const b = { x: 180, y: 96 };
  return (
    <>
      {script.sheet()}
      {disc(34, 56, 8, { cls: "hot" })}
      {line(42, 56, 92, 56, { cls: "ln wide", play: script.play(until(dropped)) })}
      {outline(`M${a.x + 12} ${a.y + 10} Q${a.x + 50} ${a.y + 50} ${b.x - 6} ${b.y - 14}`, { cls: "ln" })}
      {outline(`M${b.x - 14} ${b.y - 6} Q${b.x - 30} ${b.y - 50} ${a.x + 10} ${a.y + 4}`, { cls: "ln" })}
      {box(a.x - 16, a.y - 14, 32, 28, { cls: "fl lit" })}
      {box(b.x - 16, b.y - 14, 32, 28, { cls: "fl lit" })}
      {[0, 1].map((i) => disc(a.x - 8 + i * 9, a.y, 3, { key: i, cls: "hot", play: i === 0 ? script.play(until(dropped)) : undefined }))}
      {disc(b.x, b.y, 3, { cls: "hot" })}
      {box(a.x - 24, a.y - 22, 48, 44, { cls: "fl dashbox", play: script.play(glow(0.6, 0.93), { rest: 0.9 }) })}
      {box(b.x - 24, b.y - 22, 48, 44, { cls: "fl dashbox", play: script.play(glow(0.64, 0.93), { rest: 0.9 }) })}
    </>
  );
};

/** If an object never leaves the function that made it, it can live in the stack frame and skip the heap altogether. */
export const cmpEscapeAnalysis: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const sweep = 0.34;
  return (
    <>
      {script.sheet()}
      {box(22, 30, 80, 92, { cls: "fl lit" })}
      {box(138, 30, 80, 92, { cls: "fl dashbox" })}
      {line(104, 50, 104, 108, { cls: "ln faint" })}
      {disc(178, 60, 10, { cls: "fl dashbox", play: script.play(staysFrom(0.55), { rest: 0.9 }) })}
      {disc(178, 60, 10, { cls: "hot", play: script.play(way([[178, 60, 0.06], [178, 60, 0.46], [62, 60, 0.62]])) })}
      {disc(178, 98, 10, { cls: "fl lit" })}
      {disc(48, 98, 10, { cls: "fl", play: script.play(way([[48, 98, 0.08], [48, 98, 0.46], [96, 98, 0.52], [178, 98, 0.6]], 0.9)) })}
      {box(18, 24, 8, 104, { cls: "band", play: script.play(way([[18, 24, 0.2], [212, 24, sweep + 0.12]], sweep + 0.14)) })}
    </>
  );
};

/** After a change only the targets that depend on it are rebuilt; everything else is reused from the last build. */
export const cmpIncrementalBuild: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const layers = [[44, 120, 196], [64, 176], [92, 150]];
  const ys = [36, 76, 114];
  const nodes = layers.flatMap((xs, layer) => xs.map((x) => ({ x, y: ys[layer], layer })));
  const edges: Array<[number, number]> = [[0, 3], [1, 3], [1, 4], [2, 4], [3, 5], [4, 5], [3, 6], [4, 6]];
  const changed = int(0, 2);
  const dirty = new Set<number>([changed]);
  edges.forEach(([from, to]) => dirty.has(from) && dirty.add(to));
  const at = (node: number) => 0.2 + nodes[node].layer * 0.22;
  return (
    <>
      {script.sheet()}
      {edges.map(([from, to], i) => line(nodes[from].x, nodes[from].y, nodes[to].x, nodes[to].y, { key: i, cls: dirty.has(from) && dirty.has(to) ? "ln wide" : "ln faint" }))}
      {nodes.map((n, i) => box(n.x - 18, n.y - 11, 36, 22, { key: i, cls: dirty.has(i) ? "fl" : "fl lit" }))}
      {nodes.map((n, i) => dirty.has(i) && box(n.x - 18, n.y - 11, 36, 22, { key: `d${i}`, cls: "fl lit", play: script.play(staysFrom(at(i) + 0.08), { rest: 0.9 }) }))}
      {nodes.map((n, i) => dirty.has(i) && disc(n.x, n.y, 5, { key: `h${i}`, cls: "hot", play: script.play(during(at(i) - 0.04, at(i) + 0.14, 0.02), { rest: 0.1 }) }))}
    </>
  );
};
