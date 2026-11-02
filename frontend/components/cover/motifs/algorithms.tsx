import { W, range, type MotifDraw } from "./draw";
import { Script, SCENE_END, SCENE_START, arrivals, choreograph, during, scene, staysFrom, step, travel, type Point, type Stop } from "./script";
import { aStar, breadthFirst, depthFirst, edgeWeight, latticeGraph, layoutShape, shortestPaths, type Graph, type Shape } from "./shapes";

// ── Sorting ─────────────────────────────────────────────────────────────────

/** Records the order of element ids after every move a sort makes; `order[slot]` is the id sitting there. */
type SortRun = (values: number[], order: number[], moved: () => void) => void;

function sortingMotif(run: SortRun): MotifDraw {
  const drawSort: MotifDraw = ({ int, float }) => {
    const script = new Script(float(9, 13));
    const count = int(8, 10);
    const values = range(count).map(() => int(1, 9) + float(0, 0.9));
    const order = range(count);
    const snapshots: number[][] = [[...order]];
    run(values, order, () => snapshots.push([...order]));
    snapshots.push([...order]);
    const pitch = 20;
    const left = (W - count * pitch) / 2;
    const heightOf = (id: number) => 12 + values[id] * 9;
    const slotOf = (snapshot: number[], id: number) => snapshot.indexOf(id);
    const moves = choreograph(script, snapshots.map((snapshot) => range(count).map((id): Point => ({ x: left + slotOf(snapshot, id) * pitch, y: 0 }))));
    return (
      <>
        {script.sheet()}
        <line className="ln faint" x1={left - 6} y1={126} x2={left + count * pitch + 2} y2={126} />
        {moves.map(({ base, play }, id) => <rect key={id} className="fl lit a-s" x={base.x} y={124 - heightOf(id)} width={pitch - 6} height={heightOf(id)} rx={4} {...play} />)}
      </>
    );
  };
  return drawSort;
}

const swapSlots = (order: number[], a: number, b: number) => ([order[a], order[b]] = [order[b], order[a]]);

/** Neighbours that are out of order swap, so the largest value bubbles to the end each pass. */
export const algBubbleSort = sortingMotif((values, order, moved) => {
  for (let end = order.length - 1; end > 0; end--) {
    for (let i = 0; i < end; i++) {
      if (values[order[i]] > values[order[i + 1]]) {
        swapSlots(order, i, i + 1);
        moved();
      }
    }
  }
});

/** Each new element slides left past larger ones into its place in the sorted prefix. */
export const algInsertionSort = sortingMotif((values, order, moved) => {
  for (let i = 1; i < order.length; i++) {
    for (let j = i; j > 0 && values[order[j - 1]] > values[order[j]]; j--) {
      swapSlots(order, j - 1, j);
      moved();
    }
  }
});

/** Everything smaller than the pivot is swapped to its left, then each side is sorted the same way. */
export const algQuickSort = sortingMotif((values, order, moved) => {
  const sort = (low: number, high: number) => {
    if (low >= high) return;
    const pivot = values[order[high]];
    let store = low;
    for (let i = low; i < high; i++) {
      if (values[order[i]] < pivot) {
        if (i !== store) {
          swapSlots(order, i, store);
          moved();
        }
        store++;
      }
    }
    if (store !== high) {
      swapSlots(order, store, high);
      moved();
    }
    sort(low, store - 1);
    sort(store + 1, high);
  };
  sort(0, order.length - 1);
});

/** Sorted runs are merged pairwise, doubling in length until one run is left. */
export const algMergeSort = sortingMotif((values, order, moved) => {
  for (let width = 1; width < order.length; width *= 2) {
    for (let start = 0; start + width < order.length; start += 2 * width) {
      const end = Math.min(start + 2 * width, order.length);
      const merged = order.slice(start, end).sort((a, b) => values[a] - values[b]);
      merged.forEach((id, i) => (order[start + i] = id));
      moved();
    }
  }
});

// ── Searching and dynamic programming ───────────────────────────────────────

/** Moves a box through successive states, holding each: `x`/`width` are in drawing units, the box is drawn at `first`. */
function boxStates(states: { left: number; width: number; at: number }[], first: { left: number; width: number }): Stop[] {
  const stops: Stop[] = [{ at: 0, o: 0, sx: states[0].width / first.width, x: states[0].left + states[0].width / 2 - first.left - first.width / 2 }];
  states.forEach((state, i) => {
    const pose = { sx: state.width / first.width, x: state.left + state.width / 2 - first.left - first.width / 2, o: 1 };
    stops.push({ at: state.at, ...pose });
    const next = states[i + 1]?.at ?? 0.9;
    stops.push({ at: state.at + (next - state.at) * 0.6, ...pose });
  });
  const last = stops[stops.length - 1];
  stops.push({ at: 0.93, sx: last.sx, x: last.x, o: 1 }, { at: 0.97, sx: last.sx, x: last.x, o: 0 });
  return stops;
}

/** The search range halves around the midpoint each step until the target is the only cell left. */
export const algBinarySearch: MotifDraw = ({ int, float }) => {
  const script = new Script(float(8, 11));
  const cells = int(12, 16);
  const pitch = 204 / cells;
  const left = 18;
  const target = int(0, cells - 1);
  const states: { low: number; high: number; mid: number }[] = [];
  for (let low = 0, high = cells - 1; low <= high; ) {
    const mid = (low + high) >> 1;
    states.push({ low, high, mid });
    if (mid === target) break;
    if (mid < target) low = mid + 1;
    else high = mid - 1;
  }
  const at = (k: number) => step(k, states.length, 0.1, 0.78);
  const first = { left, width: cells * pitch };
  const band = boxStates(states.map(({ low, high }, k) => ({ left: left + low * pitch, width: (high - low + 1) * pitch, at: at(k) })), first);
  const probe: Stop[] = [{ at: 0, o: 0 }, ...states.flatMap(({ mid }, k) => [{ at: at(k), x: mid * pitch, o: 1 }, { at: at(k) + 0.05, x: mid * pitch, o: 1 }]), { at: 0.93, x: target * pitch, o: 1 }, { at: 0.97, o: 0 }];
  return (
    <>
      {script.sheet()}
      <rect className="band a-s" x={first.left} y={52} width={first.width} height={30} rx={6} {...script.play(band)} />
      {range(cells).map((i) => <rect key={i} className="fl" x={left + i * pitch + 1} y={56} width={pitch - 2} height={22} rx={3} />)}
      <rect className="fl lit a-s" x={left + target * pitch + 1} y={56} width={pitch - 2} height={22} rx={3} {...script.play(staysFrom(at(states.length - 1) + 0.04), { rest: 0.9 })} />
      <circle className="hot a-s" cx={left + pitch / 2} cy={96} r={3.5} {...script.play(probe)} />
    </>
  );
};

/** A table fills cell by cell, each answer built from the neighbours above and to the left. */
export const algDpTable: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const columns = int(7, 9);
  const rows = int(4, 5);
  const size = { width: 22, height: 17, gap: 3 };
  const left = (W - columns * (size.width + size.gap) + size.gap) / 2;
  const top = 30;
  const centre = (r: number, c: number): Point => ({ x: left + c * (size.width + size.gap) + size.width / 2, y: top + r * (size.height + size.gap) + size.height / 2 });
  const cells = range(rows * columns).map((i) => ({ r: Math.floor(i / columns), c: i % columns }));
  const at = (i: number) => step(i, cells.length, 0.08, 0.84);
  const follow = (pick: (r: number, c: number) => Point | undefined): Stop[] => [
    { at: 0, o: 0 },
    ...cells.flatMap(({ r, c }, i) => {
      const point = pick(r, c);
      const here = point ?? centre(r, c);
      return [{ at: at(i), x: here.x - centre(0, 0).x, y: here.y - centre(0, 0).y, o: point ? 1 : 0 }, { at: at(i) + 0.5 * (at(1) - at(0)), x: here.x - centre(0, 0).x, y: here.y - centre(0, 0).y, o: point ? 1 : 0 }];
    }),
    { at: 0.93, o: 0 },
  ];
  const ring = (r: number, c: number) => <rect key={`${r}-${c}`} className="fl" x={centre(r, c).x - size.width / 2} y={centre(r, c).y - size.height / 2} width={size.width} height={size.height} rx={4} />;
  return (
    <>
      {script.sheet()}
      {cells.map(({ r, c }) => ring(r, c))}
      {cells.map(({ r, c }, i) => <rect key={i} className="fl lit a-s" x={centre(r, c).x - size.width / 2} y={centre(r, c).y - size.height / 2} width={size.width} height={size.height} rx={4} {...script.play(staysFrom(at(i) + 0.01))} />)}
      <circle className="hot a-s" cx={centre(0, 0).x} cy={centre(0, 0).y} r={3.5} {...script.play(follow((r, c) => centre(r, c)))} />
      <circle className="ln wide a-s" cx={centre(0, 0).x} cy={centre(0, 0).y} r={5} {...script.play(follow((r, c) => (c > 0 ? centre(r, c - 1) : undefined)))} />
      <circle className="ln wide a-s" cx={centre(0, 0).x} cy={centre(0, 0).y} r={5} {...script.play(follow((r, c) => (r > 0 ? centre(r - 1, c) : undefined)))} />
    </>
  );
};

/** A window over an array widens until its sum is large enough, then narrows from the left, so each element is visited twice at most. */
export const algSlidingWindow: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const cells = int(12, 15);
  const pitch = 204 / cells;
  const left = 18;
  const values = range(cells).map(() => int(1, 4));
  const wanted = int(8, 11);
  const states: { low: number; high: number }[] = [];
  let sum = 0;
  for (let low = 0, high = 0; high < cells; high++) {
    sum += values[high];
    states.push({ low, high });
    while (sum >= wanted && low <= high) {
      sum -= values[low++];
      if (low <= high) states.push({ low, high });
    }
  }
  const at = (k: number) => step(k, states.length, 0.08, 0.84);
  const first = { left, width: pitch };
  const windowBox = boxStates(states.map(({ low, high }, k) => ({ left: left + low * pitch, width: (high - low + 1) * pitch, at: at(k) })), first);
  const marker = (pick: (state: { low: number; high: number }) => number): Stop[] => [{ at: 0, o: 0 }, ...states.flatMap((state, k) => [{ at: at(k), x: pick(state) * pitch, o: 1 }, { at: at(k) + 0.02, x: pick(state) * pitch, o: 1 }]), { at: 0.93, o: 1, x: pick(states[states.length - 1]) * pitch }, { at: 0.97, o: 0 }];
  return (
    <>
      {script.sheet()}
      <rect className="band a-s" x={first.left} y={36} width={first.width} height={58} rx={6} {...script.play(windowBox)} />
      {values.map((value, i) => <rect key={i} className="fl" x={left + i * pitch + 1.5} y={88 - value * 12} width={pitch - 3} height={value * 12} rx={3} />)}
      <circle className="hot a-s" cx={left + pitch / 2} cy={104} r={3.5} {...script.play(marker((state) => state.low))} />
      <circle className="hot a-s" cx={left + pitch / 2} cy={104} r={3.5} {...script.play(marker((state) => state.high))} style={{ ...script.play(marker((state) => state.high)).style, fill: "var(--c2)" }} />
    </>
  );
};

/** Fibonacci's call tree with a memo: each value is computed once and every repeat is answered from the cache. */
export const algMemoization: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const n = int(4, 6);
  const known = new Set<number>();
  const build = (value: number): Shape => {
    if (known.has(value)) return { children: [], mark: true };
    if (value < 2) {
      known.add(value);
      return { children: [] };
    }
    const children = [build(value - 1), build(value - 2)];
    known.add(value);
    return { children };
  };
  const nodes = layoutShape(build(n), { left: 24, right: 216, top: 26, gap: Math.min(24, 96 / n) });
  const at = (i: number) => step(i, nodes.length, 0.08, 0.84);
  return (
    <>
      {script.sheet()}
      {nodes.map((node, i) => {
        const shown = script.play(staysFrom(at(i)));
        const parent = nodes[node.parent];
        return (
          <g key={i}>
            {parent && <line className="ln a-s" x1={parent.x} y1={parent.y} x2={node.x} y2={node.y} {...shown} />}
            <circle className={`${node.mark ? "fl dashbox" : "fl lit"} a-s`} cx={node.x} cy={node.y} r={6} {...shown} />
            {node.mark && <circle className="hot a-s" cx={node.x} cy={node.y} r={2.5} {...shown} />}
          </g>
        );
      })}
    </>
  );
};

// ── Graphs ──────────────────────────────────────────────────────────────────

const drawGraph = (graph: Graph) => (
  <>
    {graph.edges.map(([a, b], i) => <line key={i} className="ln faint" x1={graph.points[a].x} y1={graph.points[a].y} x2={graph.points[b].x} y2={graph.points[b].y} />)}
    {graph.points.map((point, i) => <circle key={i} className="fl" cx={point.x} cy={point.y} r={6.5} />)}
  </>
);

/** The search spreads outward from the start one layer at a time, discovering neighbours before going deeper. */
export const algBfs: MotifDraw = (draw) => {
  const script = new Script(draw.float(9, 12));
  const graph = latticeGraph(draw, 4, 3, 0.6);
  const { order, tree } = breadthFirst(graph);
  const at = (node: number) => step(order.indexOf(node), order.length, 0.08, 0.82);
  return (
    <>
      {script.sheet()}
      {drawGraph(graph)}
      {tree.map(([from, to], i) => <line key={i} className="trace a-s" x1={graph.points[from].x} y1={graph.points[from].y} x2={graph.points[to].x} y2={graph.points[to].y} {...script.play(staysFrom(at(to)))} />)}
      {order.map((node) => <circle key={node} className="fl lit a-s" cx={graph.points[node].x} cy={graph.points[node].y} r={6.5} {...script.play(staysFrom(at(node)))} />)}
      {order.slice(1).map((node) => <circle key={node} className="ln a-s" cx={graph.points[node].x} cy={graph.points[node].y} r={6.5} {...script.play([{ at: 0, o: 0 }, { at: at(node), o: 0.9, sx: 1, sy: 1 }, { at: at(node) + 0.07, o: 0, sx: 2.6, sy: 2.6 }])} />)}
      <circle className="hot" cx={graph.points[0].x} cy={graph.points[0].y} r={3.5} />
    </>
  );
};

/** One walker dives down a path as far as it goes, then backs up to the last junction that still has somewhere new to go. */
export const algDfs: MotifDraw = (draw) => {
  const script = new Script(draw.float(9, 12));
  const graph = latticeGraph(draw, 4, 3, 0.55);
  const tour = depthFirst(graph);
  const route = tour.map((node) => graph.points[node]);
  const times = arrivals(route, 0.08, 0.84);
  const firstVisit = (node: number) => times[tour.indexOf(node)];
  const newLinks = tour.flatMap((to, i) => (i > 0 && tour.indexOf(to) === i ? [{ from: tour[i - 1], to, at: times[i] }] : []));
  return (
    <>
      {script.sheet()}
      {drawGraph(graph)}
      {newLinks.map(({ from, to, at }, i) => <line key={i} className="trace a-s" x1={graph.points[from].x} y1={graph.points[from].y} x2={graph.points[to].x} y2={graph.points[to].y} {...script.play(staysFrom(at))} />)}
      {[...new Set(tour)].map((node) => <circle key={node} className="fl lit a-s" cx={graph.points[node].x} cy={graph.points[node].y} r={6.5} {...script.play(staysFrom(firstVisit(node)))} />)}
      <circle className="hot a-s" cx={route[0].x} cy={route[0].y} r={3.5} {...script.play(travel(route, 0.08, 0.84))} />
    </>
  );
};

/** Cheapest-first: nodes are settled in order of distance from the start, and the final route is traced back through the predecessors. */
export const algDijkstra: MotifDraw = (draw) => {
  const script = new Script(draw.float(9, 12));
  const graph = latticeGraph(draw, 4, 3, 0.7);
  const { order, before } = shortestPaths(graph);
  const at = (node: number) => step(order.indexOf(node), order.length, 0.08, 0.7);
  const goal = order[order.length - 1];
  const path: number[] = [];
  for (let node = goal; node !== -1; node = before[node]) path.unshift(node);
  return (
    <>
      {script.sheet()}
      {drawGraph(graph)}
      {order.slice(1).map((node) => <line key={node} className="ln wide a-s" x1={graph.points[before[node]].x} y1={graph.points[before[node]].y} x2={graph.points[node].x} y2={graph.points[node].y} {...script.play(staysFrom(at(node)))} />)}
      {order.map((node) => <circle key={node} className="fl lit a-s" cx={graph.points[node].x} cy={graph.points[node].y} r={6.5} {...script.play(staysFrom(at(node)))} />)}
      {path.slice(1).map((node, i) => <line key={node} className="trace a-s" x1={graph.points[path[i]].x} y1={graph.points[path[i]].y} x2={graph.points[node].x} y2={graph.points[node].y} {...script.play(staysFrom(0.76 + (0.12 * i) / path.length))} />)}
      {path.map((node) => <circle key={node} className="hot a-s" cx={graph.points[node].x} cy={graph.points[node].y} r={3.5} {...script.play(staysFrom(0.76))} />)}
    </>
  );
};

/** Tasks with prerequisites: whatever has nothing left to wait for is taken out, freeing the tasks that depended on it. */
export const algTopologicalSort: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const layers = 4;
  const nodes: (Point & { layer: number })[] = [];
  const perLayer = range(layers).map(() => int(2, 3));
  perLayer.forEach((count, layer) => range(count).forEach((row) => nodes.push({ layer, x: 30 + layer * 60, y: 34 + (row + (3 - count) / 2) * 34 })));
  const edges: [number, number][] = [];
  nodes.forEach((node, to) => {
    if (node.layer === 0) return;
    const earlier = nodes.map((candidate, from) => ({ candidate, from })).filter(({ candidate }) => candidate.layer < node.layer);
    const links = new Set<number>([earlier.filter(({ candidate }) => candidate.layer === node.layer - 1)[int(0, perLayer[node.layer - 1] - 1)].from]);
    if (float(0, 1) < 0.55) links.add(earlier[int(0, earlier.length - 1)].from);
    links.forEach((from) => edges.push([from, to]));
  });
  const remaining = nodes.map((_, to) => edges.filter(([, target]) => target === to).length);
  const removed: number[] = [];
  while (removed.length < nodes.length) {
    const next = remaining.findIndex((waiting, i) => waiting === 0 && !removed.includes(i));
    removed.push(next);
    edges.forEach(([from, to]) => from === next && remaining[to]--);
  }
  const at = (node: number) => step(removed.indexOf(node), removed.length, 0.1, 0.82);
  return (
    <>
      {script.sheet()}
      {edges.map(([from, to], i) => <line key={i} className="ln a-s" x1={nodes[from].x} y1={nodes[from].y} x2={nodes[to].x} y2={nodes[to].y} {...script.play([{ at: 0, o: 0 }, { at: 0.06, o: 1 }, { at: at(from), o: 1 }, { at: at(from) + 0.04, o: 0.12 }, { at: 0.93, o: 0.12 }, { at: 0.97, o: 0 }], { rest: 0.1 })} />)}
      {nodes.map((node, i) => <circle key={i} className="fl a-s" cx={node.x} cy={node.y} r={7} {...script.play(scene)} />)}
      {nodes.map((node, i) => <circle key={i} className="fl lit a-s" cx={node.x} cy={node.y} r={7} {...script.play(staysFrom(at(i)))} />)}
      {removed.map((node, rank) => <rect key={node} className="fl lit a-s" x={120 - removed.length * 7 + rank * 14} y={128} width={11} height={7} rx={2.5} {...script.play(staysFrom(at(node)))} />)}
    </>
  );
};

// ── Backtracking ────────────────────────────────────────────────────────────

/** Queens go down the board one row at a time; when a row has no safe square the search steps back and tries the previous queen elsewhere. */
export const algBacktracking: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 15));
  const size = 5;
  const cell = 19;
  const left = (W - size * cell) / 2;
  const top = 28;
  const columnOrder = range(size).sort(() => float(-1, 1));
  const events: { row: number; column: number | null }[] = [];
  const queens: number[] = [];
  const safe = (row: number, column: number) => queens.every((other, r) => other !== column && Math.abs(other - column) !== row - r);
  const solve = (row: number): boolean => {
    if (row === size) return true;
    for (const column of columnOrder) {
      events.push({ row, column });
      if (safe(row, column)) {
        queens[row] = column;
        if (solve(row + 1)) return true;
        queens.length = row;
      }
      events.push({ row, column: null });
    }
    return false;
  };
  solve(0);
  const at = (k: number) => step(k, events.length, 0.06, 0.88);
  return (
    <>
      {script.sheet()}
      {range(size * size).map((i) => <rect key={i} className={(Math.floor(i / size) + (i % size)) % 2 ? "fl" : "fl lit"} x={left + (i % size) * cell + 1} y={top + Math.floor(i / size) * cell + 1} width={cell - 2} height={cell - 2} rx={3} />)}
      {range(size).map((row) => {
        const mine = events.map((event, k) => ({ ...event, k })).filter((event) => event.row === row);
        const stops: Stop[] = [{ at: 0, o: 0 }];
        let x = 0;
        mine.forEach(({ column, k }) => {
          if (column === null) stops.push({ at: at(k) - 0.001, x, o: 1 }, { at: at(k), x, o: 0 });
          else {
            x = column * cell;
            stops.push({ at: at(k) - 0.001, x, o: 0 }, { at: at(k), x, o: 1 });
          }
        });
        return <circle key={row} className="hot a-s" cx={left + cell / 2} cy={top + row * cell + cell / 2} r={6} {...script.play(stops, { rest: 0.88 })} />;
      })}
    </>
  );
};

/** Like Dijkstra but steered by the straight-line distance to the goal, so far fewer nodes are expanded on the way there. */
export const algAStar: MotifDraw = (draw) => {
  const script = new Script(draw.float(9, 12));
  const graph = latticeGraph(draw, 4, 3, 0.75);
  const goal = graph.points.length - 1;
  const { order, before } = aStar(graph, 0, goal);
  const at = (node: number) => step(order.indexOf(node), order.length, 0.1, 0.7);
  const path: number[] = [];
  for (let node = goal; node !== -1; node = before[node]) path.unshift(node);
  return (
    <>
      {script.sheet()}
      {drawGraph(graph)}
      {order.map((node) => <circle key={node} className="fl lit a-s" cx={graph.points[node].x} cy={graph.points[node].y} r={6.5} {...script.play(staysFrom(at(node)))} />)}
      {path.slice(1).map((node, i) => <line key={node} className="trace a-s" x1={graph.points[path[i]].x} y1={graph.points[path[i]].y} x2={graph.points[node].x} y2={graph.points[node].y} {...script.play(staysFrom(0.76 + (0.12 * i) / path.length))} />)}
      <circle className="hot" cx={graph.points[0].x} cy={graph.points[0].y} r={3.5} />
      <circle className="ln wide" cx={graph.points[goal].x} cy={graph.points[goal].y} r={10} />
    </>
  );
};

/** Kruskal: edges are tried cheapest first and kept only when they join two separate groups, so no cycle ever forms. */
export const algSpanningTree: MotifDraw = (draw) => {
  const script = new Script(draw.float(9, 12));
  const graph = latticeGraph(draw, 4, 3, 0.8);
  const sorted = graph.edges.map(([a, b]) => ({ a, b, weight: edgeWeight(graph, a, b) })).sort((x, y) => x.weight - y.weight);
  const group = graph.points.map((_, i) => i);
  const root = (node: number): number => (group[node] === node ? node : (group[node] = root(group[node])));
  const verdicts = sorted.map(({ a, b }) => {
    const [ra, rb] = [root(a), root(b)];
    if (ra === rb) return false;
    group[ra] = rb;
    return true;
  });
  const at = (k: number) => step(k, sorted.length, 0.08, 0.84);
  return (
    <>
      {script.sheet()}
      {drawGraph(graph)}
      {sorted.map(({ a, b }, k) => verdicts[k]
        ? <line key={k} className="trace a-s" x1={graph.points[a].x} y1={graph.points[a].y} x2={graph.points[b].x} y2={graph.points[b].y} {...script.play(staysFrom(at(k)))} />
        : <line key={k} className="ln dash a-s" x1={graph.points[a].x} y1={graph.points[a].y} x2={graph.points[b].x} y2={graph.points[b].y} {...script.play(during(at(k), at(k) + 0.05, 0.01), { rest: 0 })} />)}
    </>
  );
};

/** Each tree node stores the answer for a range; a query is answered by the few nodes whose ranges exactly tile it. */
export const algSegmentTree: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const leaves = 8;
  const pitch = 26;
  const left = (W - leaves * pitch) / 2 + pitch / 2;
  const node = (level: number, index: number): Point => {
    const span = 2 ** level;
    return { x: left + (index * span + (span - 1) / 2) * pitch, y: 116 - level * 27 };
  };
  const from = int(0, 4);
  const to = int(from + 2, leaves - 1);
  const tiles: { level: number; index: number }[] = [];
  const cover = (level: number, index: number) => {
    const span = 2 ** level;
    const [lo, hi] = [index * span, index * span + span - 1];
    if (hi < from || lo > to) return;
    if (lo >= from && hi <= to) tiles.push({ level, index });
    else {
      cover(level - 1, index * 2);
      cover(level - 1, index * 2 + 1);
    }
  };
  cover(3, 0);
  const levels = range(4);
  return (
    <>
      {script.sheet()}
      {levels.slice(1).flatMap((level) => range(leaves >> level).flatMap((index) => [0, 1].map((side) => {
        const parent = node(level, index);
        const child = node(level - 1, index * 2 + side);
        return <line key={`${level}-${index}-${side}`} className="ln faint" x1={parent.x} y1={parent.y} x2={child.x} y2={child.y} />;
      })))}
      {levels.flatMap((level) => range(leaves >> level).map((index) => <circle key={`${level}-${index}`} className="fl" cx={node(level, index).x} cy={node(level, index).y} r={level === 0 ? 7 : 8.5} />))}
      <rect className="band a-s" x={left + from * pitch - pitch / 2} y={104} width={(to - from + 1) * pitch} height={26} rx={7} {...script.play(staysFrom(0.1))} />
      {tiles.map(({ level, index }, k) => <circle key={`${level}-${index}`} className="hot a-s" cx={node(level, index).x} cy={node(level, index).y} r={level === 0 ? 4 : 5} {...script.play(staysFrom(0.3 + k * 0.14))} />)}
    </>
  );
};
