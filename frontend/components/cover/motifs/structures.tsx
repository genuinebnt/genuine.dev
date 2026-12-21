import { W, range, type MotifDraw } from "./draw";
import { Script, choreograph, during, scene, staysFrom, step, travel, type Placement, type Point, type Stop } from "./script";
import { layoutShape, type Shape } from "./shapes";

const triangle = (centre: Point, half = 10, height = 16) => `M ${centre.x} ${centre.y - height / 2} L ${centre.x + half} ${centre.y + height / 2} L ${centre.x - half} ${centre.y + height / 2} Z`;

// ── Trees ───────────────────────────────────────────────────────────────────

/** Distinct keys whose binary search tree is at most four levels deep: an ascending run would draw a bare diagonal chain. */
function balancedInsertionOrder(count: number, int: (min: number, max: number) => number): number[] {
  const levels = (keys: number[]) => {
    const tree: Array<{ key: number; left?: number; right?: number }> = [];
    let deepest = 0;
    keys.forEach((key, id) => {
      tree.push({ key });
      let at = 0;
      let depth = 0;
      while (id > 0) {
        depth += 1;
        const side = key < tree[at].key ? "left" : "right";
        const next = tree[at][side];
        if (next === undefined) {
          tree[at][side] = id;
          break;
        }
        at = next;
      }
      deepest = Math.max(deepest, depth);
    });
    return deepest;
  };
  let keys: number[] = [];
  for (let attempt = 0; attempt < 40 && (attempt === 0 || levels(keys) > 3); attempt += 1) {
    keys = [];
    while (keys.length < count) {
      const key = int(1, 99);
      if (!keys.includes(key)) keys.push(key);
    }
  }
  return keys;
}

/** Values are inserted one by one: each walks down from the root, going left or right, and attaches where it falls off. */
export const dsBst: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 14));
  const count = int(7, 8);
  const keys = balancedInsertionOrder(count, int);
  type Node = { key: number; left?: Node; right?: Node; id: number; depth: number };
  const nodes: Node[] = [];
  const paths: number[][] = [];
  let root: Node | undefined;
  keys.forEach((key, id) => {
    const made: Node = { key, id, depth: 0 };
    nodes.push(made);
    const path: number[] = [];
    if (!root) root = made;
    else {
      let at = root;
      for (;;) {
        path.push(at.id);
        made.depth = at.depth + 1;
        const side = key < at.key ? "left" : "right";
        if (!at[side]) {
          at[side] = made;
          break;
        }
        at = at[side] as Node;
      }
    }
    paths.push([...path, id]);
  });
  const sortedKeys = [...keys].sort((a, b) => a - b);
  const maxDepth = Math.max(...nodes.map((node) => node.depth));
  const place = (id: number): Point => ({ x: 24 + (sortedKeys.indexOf(keys[id]) * 192) / (count - 1), y: 26 + (nodes[id].depth * 92) / Math.max(3, maxDepth) });
  const parentOf = (id: number) => (paths[id].length > 1 ? paths[id][paths[id].length - 2] : -1);
  const window = 0.8 / count;
  const start = (id: number) => 0.06 + id * window;
  const tokenStops: Stop[] = [{ at: 0, o: 0 }];
  paths.forEach((path, id) => {
    const points = path.map(place);
    points.forEach((point, i) => {
      const at = start(id) + (window * 0.85 * i) / Math.max(1, points.length - 1);
      tokenStops.push({ at: i === 0 ? at - 0.001 : at, x: point.x - place(0).x, y: point.y - place(0).y, o: i === 0 && id > 0 ? 0 : 1 });
    });
    tokenStops.push({ at: start(id) + window * 0.9, x: points[points.length - 1].x - place(0).x, y: points[points.length - 1].y - place(0).y, o: 0 });
  });
  return (
    <>
      {script.sheet()}
      {nodes.map((node) => {
        const parent = parentOf(node.id);
        const shown = script.play(staysFrom(start(node.id) + window * 0.85));
        return (
          <g key={node.id}>
            {parent >= 0 && <line className="ln a-s" x1={place(parent).x} y1={place(parent).y} x2={place(node.id).x} y2={place(node.id).y} {...shown} />}
            <circle className="fl lit a-s" cx={place(node.id).x} cy={place(node.id).y} r={6.5} {...shown} />
          </g>
        );
      })}
      <circle className="hot a-s" cx={place(0).x} cy={place(0).y} r={3.5} {...script.play(tokenStops)} />
    </>
  );
};

/** A right-heavy chain is rotated left: the middle node becomes the root and the subtrees hang from their new parents. */
export const dsAvlRotation: MotifDraw = ({ pick, float }) => {
  const script = new Script(float(8, 11));
  const mirror = pick([1, -1]);
  const flip = (p: Point): Point => ({ x: 120 + (p.x - 120) * mirror, y: p.y });
  const before = { z: flip({ x: 90, y: 32 }), y: flip({ x: 135, y: 62 }), x: flip({ x: 180, y: 92 }), a: flip({ x: 56, y: 66 }), b: flip({ x: 112, y: 98 }), c: flip({ x: 158, y: 124 }), d: flip({ x: 204, y: 124 }) };
  const after = { y: flip({ x: 120, y: 32 }), z: flip({ x: 84, y: 64 }), x: flip({ x: 156, y: 64 }), a: flip({ x: 62, y: 100 }), b: flip({ x: 106, y: 100 }), c: flip({ x: 134, y: 100 }), d: flip({ x: 178, y: 100 }) };
  const [t0, t1] = [0.4, 0.58];
  const slide = (from: Point, to: Point): Stop[] => [{ at: 0, o: 0 }, { at: 0.05, o: 1 }, { at: t0, x: 0, y: 0, o: 1 }, { at: t1, x: to.x - from.x, y: to.y - from.y, o: 1 }, { at: 0.93, x: to.x - from.x, y: to.y - from.y, o: 1 }, { at: 0.97, x: to.x - from.x, y: to.y - from.y, o: 0 }];
  const links = (layout: typeof before | typeof after, shape: [keyof typeof before, keyof typeof before][]) => shape.map(([a, b]) => <line key={`${a}${b}`} className="ln" x1={layout[a].x} y1={layout[a].y} x2={layout[b].x} y2={layout[b].y} />);
  const beforeLinks: [keyof typeof before, keyof typeof before][] = [["z", "a"], ["z", "y"], ["y", "b"], ["y", "x"], ["x", "c"], ["x", "d"]];
  const afterLinks: [keyof typeof before, keyof typeof before][] = [["y", "z"], ["y", "x"], ["z", "a"], ["z", "b"], ["x", "c"], ["x", "d"]];
  const tri = (key: "a" | "b" | "c" | "d") => <path key={key} className="fl a-s" d={triangle(before[key])} {...script.play(slide(before[key], after[key]))} />;
  return (
    <>
      {script.sheet()}
      <g className="a-s" {...script.play(during(0, t0 + 0.04, 0.03), { rest: 0.1 })}>{links(before, beforeLinks)}</g>
      <g className="a-s" {...script.play(during(t1 - 0.02, 0.93, 0.04), { rest: 0.9 })}>{links(after, afterLinks)}</g>
      {(["a", "b", "c", "d"] as const).map(tri)}
      {(["z", "y", "x"] as const).map((key) => <circle key={key} className={`${key === "y" ? "fl lit" : "fl"} a-s`} cx={before[key].x} cy={before[key].y} r={8} {...script.play(slide(before[key], after[key]))} />)}
      <circle className="hot a-s" cx={before.z.x} cy={before.z.y} r={3} {...script.play(during(0.1, t0, 0.04), { rest: 0.2 })} />
      <circle className="hot a-s" cx={after.y.x} cy={after.y.y} r={3} {...script.play(staysFrom(t1 + 0.03))} />
    </>
  );
};

/** A new value enters at the bottom and swaps upward with larger parents until the smallest value sits at the root. */
export const dsHeap: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const slots: Point[] = [{ x: 120, y: 30 }, { x: 70, y: 66 }, { x: 170, y: 66 }, { x: 40, y: 104 }, { x: 100, y: 104 }, { x: 140, y: 104 }, { x: 200, y: 104 }];
  const values: number[] = [];
  while (values.length < slots.length) {
    const value = int(1, 9);
    if (!values.includes(value)) values.push(value);
  }
  const heap: number[] = [];
  const snapshots: Placement[][] = [];
  const snapshot = () => snapshots.push(values.map((_, id) => (heap.includes(id) ? slots[heap.indexOf(id)] : undefined)));
  values.forEach((_, id) => {
    heap.push(id);
    snapshot();
    for (let i = heap.length - 1; i > 0; ) {
      const parent = (i - 1) >> 1;
      if (values[heap[parent]] <= values[heap[i]]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      snapshot();
      i = parent;
    }
  });
  snapshots.push(snapshots[snapshots.length - 1]);
  const moves = choreograph(script, snapshots);
  return (
    <>
      {script.sheet()}
      {[1, 2, 3, 4, 5, 6].map((i) => <line key={i} className="ln faint" x1={slots[(i - 1) >> 1].x} y1={slots[(i - 1) >> 1].y} x2={slots[i].x} y2={slots[i].y} />)}
      {moves.map(({ base, play }, id) => <circle key={id} className="fl lit a-s" cx={base.x} cy={base.y} r={4 + values[id] * 1.15} {...play} />)}
    </>
  );
};

/** Several words are inserted; each walks down from the root, sharing the branches its prefix already has and growing new ones. */
export const dsTrie: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 14));
  type Branch = { children: Map<number, Branch>; end: boolean };
  const top: Branch = { children: new Map(), end: false };
  const words: number[][] = [];
  while (words.length < 4) {
    const word = range(int(2, 4)).map(() => int(0, 3));
    if (words.some((other) => other.join() === word.join())) continue;
    words.push(word);
    let at = top;
    for (const letter of word) {
      if (!at.children.has(letter)) at.children.set(letter, { children: new Map(), end: false });
      at = at.children.get(letter) as Branch;
    }
    at.end = true;
  }
  const toShape = (branch: Branch): Shape => ({ mark: branch.end, children: [...branch.children.keys()].sort().map((letter) => toShape(branch.children.get(letter) as Branch)) });
  const nodes = layoutShape(toShape(top), { left: 24, right: 216, top: 28, gap: 26 });
  const indexOf = (word: number[]) => {
    let index = 0;
    let at = top;
    const path = [0];
    for (const letter of word) {
      const keys = [...at.children.keys()].sort();
      let next = index + 1;
      for (const key of keys) {
        if (key === letter) break;
        next += subtreeSize(at.children.get(key) as Branch);
      }
      index = next;
      path.push(index);
      at = at.children.get(letter) as Branch;
    }
    return path;
  };
  function subtreeSize(branch: Branch): number {
    return 1 + [...branch.children.values()].reduce((sum, child) => sum + subtreeSize(child), 0);
  }
  const window = 0.8 / words.length;
  const paths = words.map(indexOf);
  const arrival = new Map<number, number>();
  paths.forEach((path, w) => path.forEach((node, i) => !arrival.has(node) && arrival.set(node, 0.06 + w * window + (window * 0.8 * i) / Math.max(1, path.length - 1))));
  const token: Stop[] = [{ at: 0, o: 0 }];
  paths.forEach((path, w) => {
    const time = (i: number) => 0.06 + w * window + (window * 0.8 * i) / Math.max(1, path.length - 1);
    path.forEach((node, i) => token.push({ at: time(i) - (i === 0 ? 0.001 : 0), x: nodes[node].x - nodes[0].x, y: nodes[node].y - nodes[0].y, o: i === 0 && w > 0 ? 0 : 1 }));
    const end = nodes[path[path.length - 1]];
    token.push({ at: 0.06 + w * window + window * 0.88, x: end.x - nodes[0].x, y: end.y - nodes[0].y, o: 0 });
  });
  return (
    <>
      {script.sheet()}
      {nodes.map((node, i) => {
        const shown = script.play(staysFrom(arrival.get(i) ?? 0.5));
        return (
          <g key={i}>
            {node.parent >= 0 && <line className="ln a-s" x1={nodes[node.parent].x} y1={nodes[node.parent].y} x2={node.x} y2={node.y} {...shown} />}
            <circle className={`${node.mark ? "fl lit" : "fl"} a-s`} cx={node.x} cy={node.y} r={node.mark ? 7 : 5.5} {...shown} />
          </g>
        );
      })}
      <circle className="hot a-s" cx={nodes[0].x} cy={nodes[0].y} r={3} {...script.play(token)} />
    </>
  );
};

// ── Linear structures ───────────────────────────────────────────────────────

/** Every key is hashed to a bucket and appended to its chain, so keys that collide simply queue up. */
export const dsHashTable: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const buckets = int(5, 6);
  const keys = int(8, 10);
  const pitch = 100 / buckets;
  const home = (b: number): Point => ({ x: 70, y: 26 + b * pitch + pitch / 2 - 2 });
  const chainLengths = range(buckets).map(() => 0);
  const placed = range(keys).map(() => {
    const bucket = int(0, buckets - 1);
    return { bucket, slot: chainLengths[bucket]++ };
  });
  const target = ({ bucket, slot }: { bucket: number; slot: number }): Point => ({ x: 104 + slot * 20, y: home(bucket).y });
  const gate: Point = { x: 20, y: 76 };
  const window = 0.8 / keys;
  return (
    <>
      {script.sheet()}
      <rect className="fl lit" x={gate.x - 12} y={gate.y - 10} width={24} height={20} rx={5} />
      {range(buckets).map((b) => <rect key={b} className="fl" x={48} y={home(b).y - 8} width={44} height={16} rx={4} />)}
      {placed.map((item, k) => {
        const at = 0.06 + k * window;
        const to = target(item);
        const prior = item.slot === 0 ? home(item.bucket).x + 22 : target({ ...item, slot: item.slot - 1 }).x;
        const shown = script.play([{ at: 0, o: 0 }, { at: at, x: 0, y: 0, o: 0 }, { at: at + 0.01, x: 0, y: 0, o: 1 }, { at: at + window * 0.8, x: to.x - gate.x, y: to.y - gate.y, o: 1 }, { at: 0.93, x: to.x - gate.x, y: to.y - gate.y, o: 1 }, { at: 0.97, x: to.x - gate.x, y: to.y - gate.y, o: 0 }]);
        return (
          <g key={k}>
            <line className="ln a-s" x1={prior} y1={to.y} x2={to.x} y2={to.y} {...script.play(staysFrom(at + window * 0.8))} />
            <circle className="fl lit a-s" cx={gate.x} cy={gate.y} r={6.5} {...shown} />
          </g>
        );
      })}
    </>
  );
};

/** Express lanes: the search runs along the sparse top level and drops down a level whenever the next stop would overshoot. */
export const dsSkipList: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const count = int(8, 10);
  const levels = 3;
  const pitch = 204 / (count - 1);
  const height = range(count).map((i) => (i === 0 ? levels : 1 + (int(0, 3) >= 2 ? 1 : 0) + (int(0, 5) === 0 ? 1 : 0)));
  const x = (i: number) => 18 + i * pitch;
  const y = (level: number) => 112 - level * 30;
  const target = int(Math.ceil(count / 2), count - 1);
  const route: Point[] = [];
  let here = 0;
  for (let level = levels - 1; level >= 0; level--) {
    route.push({ x: x(here), y: y(level) });
    for (let next = here + 1; next < count; next++) {
      if (height[next] > level) {
        if (next > target) break;
        here = next;
        route.push({ x: x(here), y: y(level) });
      }
    }
  }
  return (
    <>
      {script.sheet()}
      {range(levels).map((level) => {
        const members = range(count).filter((i) => height[i] > level);
        return <polyline key={level} className="ln faint" points={members.map((i) => `${x(i)},${y(level)}`).join(" ")} fill="none" />;
      })}
      {range(count).flatMap((i) => range(height[i]).map((level) => <rect key={`${i}-${level}`} className={i === target && level === 0 ? "fl lit" : "fl"} x={x(i) - 5} y={y(level) - 5} width={10} height={10} rx={3} />))}
      <circle className="hot a-s" cx={route[0].x} cy={route[0].y} r={3.5} {...script.play(travel(route, 0.1, 0.8))} />
      <rect className="fl lit a-s" x={x(target) - 5} y={y(0) - 5} width={10} height={10} rx={3} {...script.play(staysFrom(0.8))} />
    </>
  );
};

/** Items set several bits each; a lookup that finds any of its bits clear is certainly absent, while all set only means probably present. */
export const dsBloomFilter: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const bits = 24;
  const pitch = 204 / bits;
  const bitX = (i: number) => 18 + i * pitch + pitch / 2;
  const hashes = (): number[] => [...new Set(range(3).map(() => int(0, bits - 1)))];
  const inserted = [hashes(), hashes()];
  const stored = new Set(inserted.flat());
  const known = [...stored];
  const falsePositive = range(3).map(() => known[int(0, known.length - 1)]);
  const absent = (() => {
    for (;;) {
      const candidate = hashes();
      if (candidate.some((b) => !stored.has(b))) return candidate;
    }
  })();
  const items = [{ bits: inserted[0], at: 0.14, add: true }, { bits: inserted[1], at: 0.32, add: true }, { bits: absent, at: 0.52, add: false }, { bits: falsePositive, at: 0.7, add: false }];
  const itemX = (k: number) => 36 + k * 56;
  const firstSet = new Map<number, number>();
  items.filter((item) => item.add).forEach((item) => item.bits.forEach((b) => !firstSet.has(b) && firstSet.set(b, item.at)));
  return (
    <>
      {script.sheet()}
      {items.map((item, k) => item.bits.map((b) => <line key={`${k}-${b}`} className="ln a-s" x1={itemX(k)} y1={52} x2={bitX(b)} y2={96} {...script.play(during(item.at, item.at + 0.07, 0.015), { rest: 0 })} />))}
      {range(bits).map((i) => <rect key={i} className="fl" x={bitX(i) - pitch / 2 + 1} y={96} width={pitch - 2} height={20} rx={3} />)}
      {[...firstSet].map(([b, at]) => <rect key={b} className="fl lit a-s" x={bitX(b) - pitch / 2 + 1} y={96} width={pitch - 2} height={20} rx={3} {...script.play(staysFrom(at + 0.03))} />)}
      {items.map((item, k) => <circle key={k} className="fl" cx={itemX(k)} cy={44} r={8} />)}
      {items.map((item, k) => (item.add || k === 3) && <circle key={k} className="hot a-s" cx={itemX(k)} cy={44} r={3.5} {...script.play(staysFrom(item.at + 0.05))} />)}
    </>
  );
};

/** Elements start as separate sets; each union points one set's root at the other's, merging whole groups with a single link. */
export const dsUnionFind: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const count = 8;
  const pitch = 26;
  const x = (i: number) => 120 + (i - (count - 1) / 2) * pitch;
  const baseline = 112;
  const parent = range(count);
  const size = range(count).map(() => 1);
  const root = (i: number): number => (parent[i] === i ? i : root(parent[i]));
  const unions: { child: number; parent: number; at: number }[] = [];
  const members = new Map<number, number>();
  for (let tries = 0; unions.length < 5 && tries < 40; tries++) {
    const [a, b] = [root(int(0, count - 1)), root(int(0, count - 1))];
    if (a === b) continue;
    const [small, large] = size[a] < size[b] ? [a, b] : [b, a];
    parent[small] = large;
    size[large] += size[small];
    unions.push({ child: small, parent: large, at: 0.12 + unions.length * 0.15 });
    range(count).filter((i) => root(i) === large).forEach((i) => !members.has(i) && members.set(i, 0.12 + (unions.length - 1) * 0.15));
  }
  return (
    <>
      {script.sheet()}
      {unions.map(({ child, parent: target, at }, k) => <path key={k} className="ln wide a-s" d={`M ${x(child)} ${baseline - 8} Q ${(x(child) + x(target)) / 2} ${baseline - 16 - Math.abs(x(child) - x(target)) * 0.7} ${x(target)} ${baseline - 8}`} fill="none" {...script.play(staysFrom(at))} />)}
      {range(count).map((i) => <circle key={i} className="fl" cx={x(i)} cy={baseline} r={8} />)}
      {[...members].map(([i, at]) => <circle key={i} className="fl lit a-s" cx={x(i)} cy={baseline} r={8} {...script.play(staysFrom(at + 0.02))} />)}
      {range(count).filter((i) => root(i) === i && size[i] > 1).map((i) => <circle key={i} className="hot a-s" cx={x(i)} cy={baseline} r={3.5} {...script.play(staysFrom(0.8))} />)}
    </>
  );
};

/** Each access moves its item to the front of the list; when something new arrives, the item at the back is evicted. */
export const dsLruCache: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const capacity = 4;
  const accesses = 6;
  const order: number[] = range(capacity);
  let created = capacity;
  const trace: number[][] = [[...order]];
  for (let k = 0; k < accesses; k++) {
    const hit = int(0, 2) > 0;
    if (hit) {
      const id = order.splice(int(1, order.length - 1), 1)[0];
      order.unshift(id);
    } else {
      order.pop();
      order.unshift(created++);
    }
    trace.push([...order]);
  }
  const slotX = (slot: number): Point => ({ x: 42 + slot * 48, y: 72 });
  const snapshots: Placement[][] = trace.map((arrangement) => range(created).map((id) => (arrangement.includes(id) ? slotX(arrangement.indexOf(id)) : undefined)));
  snapshots.push(snapshots[snapshots.length - 1]);
  const moves = choreograph(script, snapshots);
  const heights = range(created).map(() => 8 + int(0, 14));
  return (
    <>
      {script.sheet()}
      {range(capacity).map((slot) => <rect key={slot} className="fl dashbox" x={slotX(slot).x - 22} y={slotX(slot).y - 20} width={44} height={40} rx={8} />)}
      <rect className="hot" x={slotX(0).x - 22} y={slotX(0).y - 28} width={44} height={3} rx={1.5} />
      <line className="ln dash" x1={slotX(capacity - 1).x - 22} y1={slotX(0).y + 30} x2={slotX(capacity - 1).x + 22} y2={slotX(0).y + 30} />
      {moves.map(({ base, play }, id) => (
        <g key={id}>
          <rect className="fl lit a-s" x={base.x - 18} y={base.y - 16} width={36} height={32} rx={7} {...play} />
          <rect className="hot a-s" x={base.x - 7} y={base.y + 12 - heights[id]} width={14} height={heights[id] - 4} rx={3} {...play} />
        </g>
      ))}
    </>
  );
};
