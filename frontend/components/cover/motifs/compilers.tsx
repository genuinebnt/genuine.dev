import { WIDE, WIDE_CX, range, type MotifDraw } from "./draw";
import { Script, SCENE_END, SCENE_START, arrivals, during, scene, staysFrom, step, travel, type Point, type Stop } from "./script";
import { postOrder, randomTree } from "./shapes";

const SHADES = ["var(--c)", "var(--c2)", "color-mix(in oklab, var(--c) 40%, var(--fg))", "color-mix(in oklab, var(--c2) 40%, var(--fg))", "var(--dim)"];

// ── Front end ───────────────────────────────────────────────────────────────

/** A cursor scans source glyphs; each finished token drops into a typed chip below. */
export const cmpLexer: MotifDraw = ({ int, float, pick }) => {
  const script = new Script(float(7, 10));
  const glyphCount = int(17, 22);
  const pitch = Math.min(17, 330 / glyphCount);
  const left = (WIDE - glyphCount * pitch) / 2;
  const tokens: { start: number; length: number; look: string }[] = [];
  for (let start = 0; start < glyphCount; ) {
    const length = Math.min(glyphCount - start, int(1, 5));
    tokens.push({ start, length, look: length === 1 ? "fl dashbox" : pick(["fl", "fl lit"]) });
    start += length;
  }
  const finishedAt = (glyph: number) => SCENE_START + ((SCENE_END - SCENE_START) * glyph) / glyphCount;
  return (
    <>
      {script.sheet()}
      {range(glyphCount).map((i) => <rect key={i} className="fl" x={left + i * pitch} y={32} width={pitch - 3.4} height={26} rx={3} />)}
      {tokens.map(({ start, length, look }) => {
        const centre = left + (start + length / 2) * pitch - 1.7;
        const shown = script.play(staysFrom(finishedAt(start + length)));
        return (
          <g key={start}>
            <line className="ln faint a-s" x1={centre} y1={62} x2={centre} y2={88} {...shown} />
            <rect className={`${look} a-s`} x={left + start * pitch} y={88} width={length * pitch - 3.4} height={22} rx={5} {...shown} />
          </g>
        );
      })}
      <rect className="hot a-s" x={left - 2.5} y={28} width={3} height={34} rx={1.5} {...script.play(travel([{ x: 0, y: 0 }, { x: glyphCount * pitch, y: 0 }]), { ease: "linear" })} />
    </>
  );
};

/** A parse head walks the input and the syntax tree grows under it, node by node in source order. */
export const cmpParser: MotifDraw = (draw) => {
  const script = new Script(draw.float(7, 10));
  const nodes = randomTree(draw, 3, 2, 0.75, { left: 48, right: 308, top: 32, gap: 31 });
  const arrival = (i: number) => step(i, nodes.length);
  const headStops: Stop[] = [{ at: 0, o: 0 }, ...nodes.map((node, i) => ({ at: arrival(i), x: node.x - nodes[0].x, y: node.y - nodes[0].y, o: 1 })), { at: 0.93, x: nodes[nodes.length - 1].x - nodes[0].x, y: nodes[nodes.length - 1].y - nodes[0].y, o: 1 }, { at: 0.97, o: 0 }];
  return (
    <>
      {script.sheet()}
      {nodes.map((node, i) => {
        const shown = script.play(staysFrom(arrival(i)));
        const parent = nodes[node.parent];
        return (
          <g key={i}>
            {parent && <line className="ln a-s" x1={parent.x} y1={parent.y} x2={node.x} y2={node.y} {...shown} />}
            <circle className={`fl a-s${nodes.some((other) => other.parent === i) ? " lit" : ""}`} cx={node.x} cy={node.y} r={6.5} {...shown} />
          </g>
        );
      })}
      <circle className="hot a-s" cx={nodes[0].x} cy={nodes[0].y} r={4} {...script.play(headStops)} />
    </>
  );
};

// ── Optimisation ────────────────────────────────────────────────────────────

/** Leaves of an expression collapse into their operator, which becomes a single computed value. */
export const cmpConstFold: MotifDraw = ({ float, int }) => {
  const script = new Script(float(7, 10));
  const root: Point = { x: WIDE_CX, y: 34 };
  const mids: Point[] = [{ x: 100, y: 74 }, { x: 260, y: 74 }];
  const leaves: Point[] = [{ x: 56, y: 114 }, { x: 144, y: 114 }, { x: 216, y: 114 }, { x: 304, y: 114 }];
  const leftFirst = int(0, 1) === 0;
  const collapse = (mid: number) => ((mid === 0) === leftFirst ? 0.3 : 0.5);
  const radius = float(7.5, 9);
  const into = (from: Point, to: Point, start: number, end: number): Stop[] => [{ at: 0, o: 0 }, { at: 0.06, o: 1 }, { at: start, x: 0, y: 0, o: 1 }, { at: end, x: to.x - from.x, y: to.y - from.y, o: 0 }];
  const rest = { rest: 0.12 };
  return (
    <>
      {script.sheet()}
      {leaves.map((leaf, i) => {
        const mid = mids[i >> 1];
        const when = collapse(i >> 1);
        return (
          <g key={i}>
            <line className="ln a-s" x1={mid.x} y1={mid.y} x2={leaf.x} y2={leaf.y} {...script.play(during(0.04, when + 0.02), rest)} />
            <circle className="fl a-s" cx={leaf.x} cy={leaf.y} r={radius} {...script.play(into(leaf, mid, when - 0.02, when + 0.08), rest)} />
          </g>
        );
      })}
      {mids.map((mid, i) => (
        <g key={i}>
          <line className="ln a-s" x1={root.x} y1={root.y} x2={mid.x} y2={mid.y} {...script.play(during(0.04, 0.72), rest)} />
          <circle className="fl lit a-s" cx={mid.x} cy={mid.y} r={radius + 1} {...script.play(into(mid, root, 0.7 - 0.02, 0.8), rest)} />
          <circle className="hot a-s" cx={mid.x} cy={mid.y} r={radius - 2} {...script.play([{ at: 0, o: 0 }, { at: collapse(i) + 0.06, o: 0 }, { at: collapse(i) + 0.1, o: 1 }, { at: 0.68, x: 0, y: 0, o: 1 }, { at: 0.78, x: root.x - mid.x, y: root.y - mid.y, o: 0 }], { rest: 0.3 })} />
        </g>
      ))}
      <circle className="fl lit a-s" cx={root.x} cy={root.y} r={radius + 2} {...script.play(scene, rest)} />
      <circle className="hot a-s" cx={root.x} cy={root.y} r={radius - 1} {...script.play(staysFrom(0.78))} />
    </>
  );
};

/** Instructions nobody reads are struck out and the rest close up, so the code gets shorter. */
export const cmpDeadCode: MotifDraw = ({ int, float }) => {
  const script = new Script(float(7, 10));
  const lines = int(7, 9);
  const pitch = 13;
  const widths = range(lines).map(() => float(90, 250));
  const dead = new Set<number>();
  const wanted = int(2, 3);
  while (dead.size < wanted) dead.add(int(1, lines - 2));
  const deadLines = [...dead].sort((a, b) => a - b);
  const strikeAt = (line: number) => 0.28 + 0.14 * deadLines.indexOf(line);
  return (
    <>
      {script.sheet()}
      {range(lines).map((i) => {
        const y = 22 + i * pitch;
        if (dead.has(i)) {
          const when = strikeAt(i);
          return (
            <g key={i}>
              <rect className="fl dashbox a-s" x={52} y={y} width={widths[i]} height={9} rx={3} {...script.play([{ at: 0, o: 0 }, { at: 0.06, o: 1 }, { at: when + 0.06, o: 1 }, { at: when + 0.12, o: 0 }], { rest: 0.95 })} />
              <line className="ln wide a-s" x1={46} y1={y + 4.5} x2={58 + widths[i]} y2={y + 4.5} {...script.play(during(when, when + 0.06, 0.02), { rest: 0 })} />
            </g>
          );
        }
        const above = deadLines.filter((line) => line < i);
        const shifts: Stop[] = above.flatMap((line, k) => [{ at: strikeAt(line) + 0.08, y: -pitch * k, o: 1 }, { at: strikeAt(line) + 0.16, y: -pitch * (k + 1), o: 1 }]);
        return <rect key={i} className="fl lit a-s" x={52} y={y} width={widths[i]} height={9} rx={3} {...script.play([{ at: 0, o: 0 }, { at: 0.06, y: 0, o: 1 }, ...shifts, { at: 0.93, y: -pitch * above.length, o: 1 }, { at: 0.97, y: -pitch * above.length, o: 0 }])} />;
      })}
    </>
  );
};

/** A call is replaced by a copy of the callee's body, pushing the caller's remaining code down. */
export const cmpInline: MotifDraw = ({ float }) => {
  const script = new Script(float(7, 10));
  const pitch = 16;
  const callerX = 24;
  const calleeX = 172;
  const callRow = 2;
  const bodyLines = 3;
  const caller = range(5);
  const widths = range(5).map(() => float(60, 126));
  const body = range(bodyLines).map(() => float(60, 112));
  return (
    <>
      {script.sheet()}
      <rect className="fl dashbox" x={calleeX - 8} y={24} width={132} height={bodyLines * pitch + 12} rx={8} />
      {body.map((width, i) => <rect key={i} className="fl" x={calleeX} y={28 + i * pitch} width={width} height={9} rx={3} />)}
      <line className="ln dash a-s" x1={callerX + 132} y1={28 + callRow * pitch + 4} x2={calleeX - 8} y2={32} {...script.play(during(0.04, 0.34), { rest: 0 })} />
      {caller.map((i) => {
        const y = 28 + i * pitch;
        if (i === callRow) return <rect key={i} className="fl dashbox lit a-s" x={callerX} y={y} width={130} height={9} rx={3} {...script.play([{ at: 0, o: 0 }, { at: 0.06, o: 1 }, { at: 0.5, o: 1 }, { at: 0.58, o: 0 }], { rest: 0 })} />;
        const pushed = i > callRow ? pitch * (bodyLines - 1) : 0;
        return <rect key={i} className="fl a-s" x={callerX} y={y} width={widths[i]} height={9} rx={3} {...script.play([{ at: 0, o: 0 }, { at: 0.06, y: 0, o: 1 }, { at: 0.42, y: 0, o: 1 }, { at: 0.56, y: pushed, o: 1 }, { at: 0.93, y: pushed, o: 1 }, { at: 0.97, y: pushed, o: 0 }])} />;
      })}
      {body.map((width, i) => {
        const from = 28 + i * pitch;
        const to = 28 + (callRow + i) * pitch;
        const leaves = 0.3 + i * 0.05;
        return <rect key={i} className="fl lit a-s" x={calleeX} y={from} width={width} height={9} rx={3} {...script.play([{ at: 0, o: 0 }, { at: leaves, x: 0, y: 0, o: 0 }, { at: leaves + 0.02, x: 0, y: 0, o: 1 }, { at: leaves + 0.16, x: callerX - calleeX, y: to - from, o: 1 }, { at: 0.93, x: callerX - calleeX, y: to - from, o: 1 }, { at: 0.97, o: 0, x: callerX - calleeX, y: to - from }])} />;
      })}
    </>
  );
};

// ── Middle and back end ─────────────────────────────────────────────────────

/** A value flows through the control-flow graph of basic blocks, taking one branch of an if or going round a loop. */
export const cmpIrCfg: MotifDraw = ({ float, pick }) => {
  const script = new Script(float(7, 10));
  const looping = pick([true, false]);
  const block = (x: number, y: number): Point => ({ x, y });
  const blocks = looping ? [block(WIDE_CX, 28), block(WIDE_CX, 64), block(270, 100), block(90, 100)] : [block(WIDE_CX, 28), block(96, 62), block(264, 62), block(WIDE_CX, 96), block(WIDE_CX, 126)];
  const links: [number, number][] = looping ? [[0, 1], [1, 2], [1, 3]] : [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4]];
  const detour = { x: 330, y: 66 };
  const route: { at: Point; block?: number }[] = looping
    ? [{ at: blocks[0], block: 0 }, { at: blocks[1], block: 1 }, { at: blocks[2], block: 2 }, { at: detour }, { at: blocks[1], block: 1 }, { at: blocks[2], block: 2 }, { at: detour }, { at: blocks[1], block: 1 }, { at: blocks[3], block: 3 }]
    : [{ at: blocks[0], block: 0 }, { at: blocks[pick([1, 2])], block: 1 }, { at: blocks[3], block: 3 }, { at: blocks[4], block: 4 }];
  if (!looping) route[1].block = blocks.indexOf(route[1].at);
  const times = arrivals(route.map((stop) => stop.at));
  return (
    <>
      {script.sheet()}
      {links.map(([a, b], i) => <line key={i} className="ln faint" x1={blocks[a].x} y1={blocks[a].y} x2={blocks[b].x} y2={blocks[b].y} />)}
      {looping && <path className="ln faint dash" d={`M ${blocks[2].x} ${blocks[2].y} Q ${detour.x + 6} ${detour.y + 10} ${blocks[1].x + 38} ${blocks[1].y - 4}`} fill="none" />}
      {blocks.map((at, i) => <rect key={i} className="fl" x={at.x - 38} y={at.y - 10} width={76} height={20} rx={6} />)}
      {route.map((stop, i) => stop.block !== undefined && <rect key={i} className="fl lit a-s" x={blocks[stop.block].x - 38} y={blocks[stop.block].y - 10} width={76} height={20} rx={6} {...script.play(during(times[i] - 0.02, times[i] + 0.1, 0.02), { rest: 0 })} />)}
      <circle className="hot a-s" cx={route[0].at.x} cy={route[0].at.y} r={5} {...script.play(travel(route.map((stop) => stop.at)))} />
    </>
  );
};

/** Registers are handed out like colours: no two values live together may share one. */
export const cmpRegAlloc: MotifDraw = ({ int, float }) => {
  const script = new Script(float(7, 10));
  const count = int(6, 8);
  const at = range(count).map((i): Point => ({ x: WIDE_CX + Math.cos((i / count) * Math.PI * 2 - Math.PI / 2) * 132, y: 66 + Math.sin((i / count) * Math.PI * 2 - Math.PI / 2) * 44 }));
  const edges: [number, number][] = [];
  for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) if (float(0, 1) < 0.42 || b === a + 1) edges.push([a, b]);
  const colour: number[] = [];
  for (let node = 0; node < count; node++) {
    const taken = new Set(edges.flatMap(([a, b]) => (a === node && b < node ? [colour[b]] : b === node && a < node ? [colour[a]] : [])));
    colour[node] = [...SHADES.keys()].find((shade) => !taken.has(shade)) as number;
  }
  const used = Math.max(...colour) + 1;
  return (
    <>
      {script.sheet()}
      {edges.map(([a, b], i) => <line key={i} className="ln faint" x1={at[a].x} y1={at[a].y} x2={at[b].x} y2={at[b].y} />)}
      {at.map((p, i) => <circle key={i} className="fl" cx={p.x} cy={p.y} r={11} />)}
      {at.map((p, i) => {
        const shown = script.play(staysFrom(step(i, count, 0.1, 0.7)));
        return <circle key={i} className="a-s" cx={p.x} cy={p.y} r={8} {...shown} style={{ ...shown.style, fill: SHADES[colour[i]] }} />;
      })}
      {range(used).map((i) => <rect key={i} className="fl" x={WIDE_CX - used * 10 + i * 20 + 1} y={124} width={16} height={8} rx={3} style={{ fill: SHADES[i] }} />)}
    </>
  );
};

/** The syntax tree is walked bottom-up and each node emits the machine instruction that implements it. */
export const cmpInstructionSelection: MotifDraw = (draw) => {
  const script = new Script(draw.float(7, 10));
  const nodes = randomTree(draw, 2, 2, 0.9, { left: 40, right: 170, top: 34, gap: 38 });
  const order = postOrder(nodes);
  const isInner = (index: number) => nodes.some((node) => node.parent === index);
  const when = (rank: number) => step(rank, order.length);
  const first = nodes[order[0]];
  const head: Stop[] = [{ at: 0, o: 0 }, ...order.map((node, rank) => ({ at: when(rank), x: nodes[node].x - first.x, y: nodes[node].y - first.y, o: 1 })), { at: 0.93, x: nodes[order[order.length - 1]].x - first.x, y: nodes[order[order.length - 1]].y - first.y, o: 1 }, { at: 0.97, o: 0 }];
  return (
    <>
      {script.sheet()}
      {nodes.map((node, i) => nodes[node.parent] && <line key={i} className="ln faint" x1={nodes[node.parent].x} y1={nodes[node.parent].y} x2={node.x} y2={node.y} />)}
      {nodes.map((node, i) => <circle key={i} className="fl" cx={node.x} cy={node.y} r={8.5} />)}
      {order.map((node, rank) => <circle key={rank} className="fl lit a-s" cx={nodes[node].x} cy={nodes[node].y} r={8.5} {...script.play(staysFrom(when(rank)))} />)}
      {order.map((node, rank) => <rect key={rank} className={`${isInner(node) ? "fl lit" : "fl"} a-s`} x={216} y={24 + rank * 16} width={isInner(node) ? 110 : 66} height={11} rx={3} {...script.play(staysFrom(when(rank) + 0.02))} />)}
      <circle className="hot a-s" cx={first.x} cy={first.y} r={4} {...script.play(head)} />
    </>
  );
};

// ── Runtime ─────────────────────────────────────────────────────────────────

/** Mark phase lights everything reachable from the roots; the sweep then frees what stayed dark. */
export const cmpMarkSweep: MotifDraw = ({ int, float }) => {
  const script = new Script(float(8, 11));
  const columns = 6;
  const rows = 3;
  const pitch = { x: 54, y: 31 };
  const cell = (index: number): Point => ({ x: 28 + (index % columns) * pitch.x + 22, y: 32 + Math.floor(index / columns) * pitch.y + 11 });
  const occupied = range(columns * rows).filter(() => float(0, 1) < 0.66);
  const roots = [occupied[0], occupied[occupied.length - 1]];
  const garbage = occupied.filter((index) => !roots.includes(index)).slice(1, 3 + int(0, 1));
  const live = occupied.filter((index) => !garbage.includes(index));
  const targetsOf = new Map<number, number[]>();
  for (const from of occupied) {
    const pool = (garbage.includes(from) ? occupied : live).filter((to) => to !== from && Math.abs((to % columns) - (from % columns)) <= 2 && Math.abs(Math.floor(to / columns) - Math.floor(from / columns)) <= 1);
    targetsOf.set(from, pool.length ? range(int(0, 2)).map(() => pool[int(0, pool.length - 1)]) : []);
  }
  const reached = [...roots];
  for (const from of reached) for (const to of targetsOf.get(from) ?? []) if (!reached.includes(to)) reached.push(to);
  const dead = occupied.filter((index) => !reached.includes(index));
  const isDeadEdge = (from: number, to: number) => dead.includes(from) || dead.includes(to);
  const swept = [{ at: 0, o: 0 }, { at: 0.06, o: 1 }, { at: 0.7, o: 1 }, { at: 0.78, o: 0 }];
  return (
    <>
      {script.sheet()}
      {range(columns * rows).filter((i) => !occupied.includes(i)).map((i) => <rect key={i} className="fl dashbox" x={cell(i).x - 22} y={cell(i).y - 11} width={44} height={22} rx={6} />)}
      {occupied.flatMap((from) => (targetsOf.get(from) ?? []).map((to) => <line key={`${from}-${to}`} className="ln faint a-s" x1={cell(from).x} y1={cell(from).y} x2={cell(to).x} y2={cell(to).y} {...script.play(isDeadEdge(from, to) ? swept : scene, { rest: isDeadEdge(from, to) ? 0.9 : 0.86 })} />))}
      {occupied.map((i) => <rect key={i} className="fl a-s" x={cell(i).x - 22} y={cell(i).y - 11} width={44} height={22} rx={6} {...script.play(dead.includes(i) ? swept : scene)} />)}
      {reached.map((i, rank) => <rect key={i} className="fl lit a-s" x={cell(i).x - 22} y={cell(i).y - 11} width={44} height={22} rx={6} {...script.play(staysFrom(step(rank, reached.length, 0.12, 0.62)))} />)}
      {roots.map((i) => <circle key={i} className="hot" cx={cell(i).x - 15} cy={cell(i).y - 6} r={3.5} />)}
    </>
  );
};

/** Live objects are copied into a fresh half of the heap, packed together; the old half is thrown away whole. */
export const cmpCopyingGc: MotifDraw = ({ int, float }) => {
  const script = new Script(float(8, 11));
  const pitch = { x: 46, y: 32 };
  const slot = (space: number, index: number): Point => ({ x: (space ? 202 : 18) + (index % 3) * pitch.x + 18, y: 34 + Math.floor(index / 3) * pitch.y + 12 });
  const used = range(9).filter(() => float(0, 1) < 0.7);
  while (used.length < 5) used.push(range(9).find((i) => !used.includes(i)) as number);
  used.sort((a, b) => a - b);
  const liveCount = Math.max(2, used.length - int(2, 3));
  const live = used.filter((_, rank) => rank % Math.ceil(used.length / liveCount) === 0 || rank === used.length - 1).slice(0, liveCount);
  const gone = [{ at: 0, o: 0 }, { at: 0.06, o: 1 }, { at: 0.74, o: 1 }, { at: 0.82, o: 0 }];
  const box = (p: Point, className: string, play = {}) => <rect className={`${className} a-s`} x={p.x - 18} y={p.y - 12} width={36} height={24} rx={6} {...play} />;
  return (
    <>
      {script.sheet()}
      <line className="ln dash a-s" x1={150} y1={74} x2={192} y2={74} {...script.play(scene)} />
      {range(9).map((i) => <rect key={i} className="fl dashbox" x={slot(1, i).x - 18} y={slot(1, i).y - 12} width={36} height={24} rx={6} />)}
      {used.map((i) => <g key={i}>{box(slot(0, i), live.includes(i) ? "fl lit" : "fl", script.play(gone))}</g>)}
      {live.map((from, rank) => {
        const start = 0.18 + rank * 0.12;
        const dx = slot(1, rank).x - slot(0, from).x;
        const dy = slot(1, rank).y - slot(0, from).y;
        return <g key={from}>{box(slot(0, from), "fl lit", script.play([{ at: 0, o: 0 }, { at: start, x: 0, y: 0, o: 0 }, { at: start + 0.01, x: 0, y: 0, o: 1 }, { at: start + 0.1, x: dx, y: dy, o: 1 }, { at: 0.93, x: dx, y: dy, o: 1 }, { at: 0.97, x: dx, y: dy, o: 0 }]))}</g>;
      })}
    </>
  );
};

/** An interpreter crawls a loop; once the counter says it is hot the loop is compiled and the pointer races. */
export const cmpJit: MotifDraw = ({ float, int }) => {
  const script = new Script(float(9, 12));
  const cells = 14;
  const pitch = 24;
  const left = (WIDE - cells * pitch) / 2 + 1.5;
  const loop = { from: 4, to: 9 };
  const compileAt = float(0.44, 0.52);
  const visits: { cell: number; at: number }[] = [];
  let clock = SCENE_START;
  const walk = (first: number, last: number, perCell: number) => {
    for (let c = first; c <= last; c++) {
      visits.push({ cell: c, at: clock });
      clock += perCell;
    }
  };
  walk(0, loop.to, 0.032);
  for (let pass = int(1, 2); pass > 0; pass--) walk(loop.from, loop.to, 0.032);
  clock = Math.max(clock, compileAt + 0.03);
  for (let pass = 0; pass < 6; pass++) walk(loop.from, loop.to, 0.0085);
  const stops: Stop[] = [{ at: 0, o: 0, x: 0 }];
  visits.forEach(({ cell, at }, i) => {
    if (i > 0 && cell < visits[i - 1].cell) stops.push({ at: at - 0.002, x: (visits[i - 1].cell) * pitch, o: 1 });
    stops.push({ at, x: cell * pitch, o: 1 });
  });
  const lastVisit = stops[stops.length - 1];
  stops.push({ at: 0.93, x: lastVisit.x, o: 1 }, { at: 0.97, x: lastVisit.x, o: 0 });
  const meter = { x: 44, width: 272 };
  return (
    <>
      {script.sheet()}
      {range(cells).map((i) => <rect key={i} className={i >= loop.from && i <= loop.to ? "fl lit" : "fl"} x={left + i * pitch} y={48} width={pitch - 3} height={30} rx={5} />)}
      {range(loop.to - loop.from + 1).map((k) => <rect key={k} className="fl lit a-s" x={left + (loop.from + k) * pitch} y={48} width={pitch - 3} height={30} rx={5} {...script.play(staysFrom(compileAt), { rest: 0.9 })} />)}
      <line className="trace a-s" x1={left + loop.from * pitch} y1={90} x2={left + (loop.to + 1) * pitch - 3} y2={90} {...script.play(staysFrom(compileAt), { rest: 0.9 })} />
      <rect className="hot a-s" x={left} y={40} width={pitch - 3} height={4} rx={2} {...script.play(stops, { ease: "linear" })} />
      <rect className="fl" x={meter.x} y={104} width={meter.width} height={10} rx={5} />
      <rect className="band a-s" x={meter.x} y={104} width={meter.width} height={10} rx={5} {...script.play([{ at: 0, sx: 0.001, x: -meter.width / 2 + 0.1, o: 1 }, { at: SCENE_START, sx: 0.001, x: -meter.width / 2 + 0.1, o: 1 }, { at: compileAt, sx: 1, x: 0, o: 1 }, { at: 0.93, sx: 1, x: 0, o: 1 }, { at: 0.97, sx: 1, x: 0, o: 0 }], { ease: "linear" })} />
    </>
  );
};

/** Source text becomes tokens, a tree, blocks and finally machine code, one stage lighting up after another. */
export const cmpPipeline: MotifDraw = ({ float }) => {
  const script = new Script(float(7, 10));
  const stages = 5;
  const box = { width: 54, gap: 18, y: 40, height: 62 };
  const left = (WIDE - (stages * box.width + (stages - 1) * box.gap)) / 2;
  const centre = (i: number): Point => ({ x: left + i * (box.width + box.gap) + box.width / 2, y: box.y + box.height / 2 });
  const stageTime = (i: number) => SCENE_START + ((SCENE_END - SCENE_START) * i) / (stages - 1);
  const icon = (i: number) => {
    const { x, y } = centre(i);
    if (i === 0) return [-9, -3, 3].map((dy, k) => <line key={k} className="ln" x1={x - 10} y1={y + dy + 3} x2={x + 10 - k * 4} y2={y + dy + 3} />);
    if (i === 1) return [-10, -2, 6].map((dx) => <rect key={dx} className="fl" x={x + dx - 1} y={y - 4} width={7} height={9} rx={2} />);
    if (i === 2) return (<><line className="ln" x1={x} y1={y - 8} x2={x - 8} y2={y + 6} /><line className="ln" x1={x} y1={y - 8} x2={x + 8} y2={y + 6} /><circle className="fl lit" cx={x} cy={y - 8} r={3.5} /><circle className="fl" cx={x - 8} cy={y + 6} r={3} /><circle className="fl" cx={x + 8} cy={y + 6} r={3} /></>);
    if (i === 3) return (<><rect className="fl" x={x - 10} y={y - 11} width={20} height={8} rx={2} /><rect className="fl" x={x - 10} y={y + 3} width={20} height={8} rx={2} /><line className="ln" x1={x} y1={y - 3} x2={x} y2={y + 3} /></>);
    return range(6).map((k) => <rect key={k} className={k % 3 === 1 ? "fl lit" : "fl"} x={x - 10 + (k % 3) * 7.5} y={y - 8 + Math.floor(k / 3) * 9} width={6} height={7} rx={1.5} />);
  };
  return (
    <>
      {script.sheet()}
      {range(stages - 1).map((i) => <line key={i} className="ln faint" x1={centre(i).x + box.width / 2} y1={centre(i).y} x2={centre(i + 1).x - box.width / 2} y2={centre(i).y} />)}
      {range(stages).map((i) => <rect key={i} className="fl" x={centre(i).x - box.width / 2} y={box.y} width={box.width} height={box.height} rx={7} />)}
      {range(stages).map((i) => <rect key={i} className="fl lit a-s" x={centre(i).x - box.width / 2} y={box.y} width={box.width} height={box.height} rx={7} {...script.play(during(stageTime(i) - 0.03, stageTime(i) + 0.1, 0.03), { rest: 0 })} />)}
      {range(stages).map((i) => <g key={i} transform={`translate(${centre(i).x} ${centre(i).y}) scale(1.5) translate(${-centre(i).x} ${-centre(i).y})`}>{icon(i)}</g>)}
      <circle className="hot a-s" cx={centre(0).x} cy={centre(0).y + 40} r={4.5} {...script.play(travel(range(stages).map((i) => ({ x: centre(i).x, y: centre(i).y + 40 }))))} />
    </>
  );
};
