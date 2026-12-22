import { W, range, type MotifDraw } from "./draw";
import { Script, during, scene, staysFrom, step, travel, type Playback, type Point, type Stop } from "./script";

const tinted = (play: Playback, fill: string): Playback => ({ ...play, style: { ...play.style, fill } });

const OWNERS = ["var(--c)", "var(--c2)", "color-mix(in oklab, var(--c) 40%, var(--fg))", "color-mix(in oklab, var(--c2) 40%, var(--fg))", "var(--fnc)"];

/** Keys and servers share one ring; a key belongs to the next server clockwise, so a new server only takes over the keys just before it. */
export const hashConsistentRing: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const centre: Point = { x: 120, y: 76 };
  const radius = 48;
  const onRing = (turn: number, grow = 1): Point => ({ x: centre.x + Math.cos(turn * Math.PI * 2 - Math.PI / 2) * radius * grow, y: centre.y + Math.sin(turn * Math.PI * 2 - Math.PI / 2) * radius * grow });
  const servers = [0.04, 0.29, 0.54, 0.79].map((turn) => turn + float(-0.03, 0.03));
  const arriving = servers[1] + (servers[2] - servers[1]) * float(0.4, 0.7);
  const keys = range(int(14, 18)).map(() => float(0, 1));
  const ownerOf = (turn: number, among: number[]) => {
    const ahead = among.map((server, i) => ({ i, gap: (server - turn + 1) % 1 })).sort((a, b) => a.gap - b.gap)[0];
    return ahead.i;
  };
  const withNew = [...servers, arriving];
  const joinAt = 0.5;
  return (
    <>
      {script.sheet()}
      <circle className="ln faint" cx={centre.x} cy={centre.y} r={radius} />
      {keys.map((turn, i) => <circle key={i} className="a-s" cx={onRing(turn).x} cy={onRing(turn).y} r={3.2} {...tinted(script.play(scene), OWNERS[ownerOf(turn, servers)])} />)}
      {keys.filter((turn) => ownerOf(turn, withNew) === 4).map((turn, i) => <circle key={i} className="a-s" cx={onRing(turn).x} cy={onRing(turn).y} r={3.2} {...tinted(script.play(staysFrom(joinAt + 0.04)), OWNERS[4])} />)}
      {servers.map((turn, i) => <circle key={i} className="fl a-s" cx={onRing(turn).x} cy={onRing(turn).y} r={7} {...tinted(script.play(scene), OWNERS[i])} />)}
      <circle className="fl a-s" cx={onRing(arriving).x} cy={onRing(arriving).y} r={7.5} {...tinted(script.play([{ at: 0, o: 0, sx: 0.2, sy: 0.2 }, { at: joinAt, o: 0, sx: 0.2, sy: 0.2 }, { at: joinAt + 0.04, o: 1, sx: 1.25, sy: 1.25 }, { at: joinAt + 0.08, o: 1, sx: 1, sy: 1 }, { at: 0.93, o: 1 }, { at: 0.97, o: 0 }]), OWNERS[4])} />
    </>
  );
};

/** Flip one input bit and about half of the output bits change, however alike the inputs were. */
export const hashAvalanche: MotifDraw = ({ int, float }) => {
  const script = new Script(float(8, 11));
  const bits = 16;
  const pitch = 13;
  const left = (W - bits * pitch) / 2 + 1;
  const flipped = int(0, bits - 1);
  const input = range(bits).map(() => int(0, 1) === 1);
  const output = range(bits).map(() => int(0, 1) === 1);
  const changed = range(bits).map(() => float(0, 1) < 0.5);
  const cell = (i: number, y: number, on: boolean, look = "fl") => <rect key={`${y}-${i}`} className={on ? `${look} lit` : look} x={left + i * pitch} y={y} width={pitch - 3} height={18} rx={3} />;
  return (
    <>
      {script.sheet()}
      {input.map((on, i) => cell(i, 28, on))}
      <rect className="fl" x={left} y={62} width={bits * pitch - 3} height={22} rx={8} />
      <rect className="band a-s" x={left} y={62} width={bits * pitch - 3} height={22} rx={8} {...script.play(during(0.22, 0.5, 0.05), { rest: 0.5 })} />
      {output.map((on, i) => cell(i, 102, on))}
      <rect className="hot a-s" x={left + flipped * pitch} y={28} width={pitch - 3} height={18} rx={3} {...script.play(staysFrom(0.14))} />
      {changed.map((flips, i) => flips && <rect key={i} className="hot a-s" x={left + i * pitch} y={102} width={pitch - 3} height={18} rx={3} {...script.play(staysFrom(0.5 + (i / bits) * 0.12))} />)}
      <line className="ln dash a-s" x1={left + flipped * pitch + 5} y1={48} x2={left + flipped * pitch + 5} y2={62} {...script.play(during(0.14, 0.4, 0.03), { rest: 0 })} />
    </>
  );
};

/** A key whose slot is taken steps along to the next free one; a run of full slots makes later keys walk further. */
export const hashLinearProbing: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const slots = 12;
  const pitch = 17;
  const left = (W - slots * pitch) / 2;
  const x = (i: number) => left + i * pitch + pitch / 2;
  const taken = new Set<number>();
  for (let i = 0; i < 5; i++) taken.add(int(1, slots - 3));
  const keys = range(3).map(() => {
    const home = int(1, slots - 4);
    let at = home;
    const route: Point[] = [{ x: x(home), y: 38 }];
    while (taken.has(at)) {
      route.push({ x: x(at), y: 72 });
      at++;
    }
    route.push({ x: x(at), y: 72 });
    taken.add(at);
    return route;
  });
  const window = 0.8 / keys.length;
  return (
    <>
      {script.sheet()}
      {range(slots).map((i) => <rect key={i} className={taken.has(i) ? "fl lit" : "fl"} x={left + i * pitch + 1} y={58} width={pitch - 2} height={28} rx={4} />)}
      {keys.map((route, k) => <circle key={k} className="hot a-s" cx={route[0].x} cy={route[0].y} r={4} {...script.play(travel(route, 0.06 + k * window, 0.06 + k * window + window * 0.85))} />)}
    </>
  );
};

/** An insert may evict the key already in its slot; the evicted key hops to its other table and may evict in turn, until one lands on an empty slot. */
export const hashCuckoo: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const slots = 7;
  const pitch = 28;
  const left = (W - slots * pitch) / 2 + pitch / 2;
  const rowY = [52, 100];
  const at = (table: number, slot: number): Point => ({ x: left + slot * pitch, y: rowY[table] });
  const hops = int(2, 3);
  const chain: { table: number; slot: number }[] = [];
  for (let k = 0; k <= hops; k++) {
    let slot = int(0, slots - 1);
    while (chain.some((link) => link.table === k % 2 && link.slot === slot)) slot = (slot + 1) % slots;
    chain.push({ table: k % 2, slot });
  }
  const filled = new Set(chain.slice(0, -1).map(({ table, slot }) => `${table}-${slot}`));
  for (let i = 0; i < 5; i++) filled.add(`${int(0, 1)}-${int(0, slots - 1)}`);
  filled.delete(`${chain[hops].table}-${chain[hops].slot}`);
  const time = (k: number) => 0.2 + k * 0.2;
  const move = (from: Point, to: Point, when: number): Stop[] => [{ at: 0, o: 0 }, { at: 0.05, x: 0, y: 0, o: 1 }, { at: when - 0.04, x: 0, y: 0, o: 1 }, { at: when + 0.06, x: to.x - from.x, y: to.y - from.y, o: 1 }, { at: 0.93, x: to.x - from.x, y: to.y - from.y, o: 1 }, { at: 0.97, x: to.x - from.x, y: to.y - from.y, o: 0 }];
  const chained = new Set(chain.slice(0, -1).map(({ table, slot }) => `${table}-${slot}`));
  return (
    <>
      {script.sheet()}
      {[0, 1].flatMap((table) => range(slots).map((slot) => <rect key={`${table}-${slot}`} className="fl dashbox" x={at(table, slot).x - 11} y={at(table, slot).y - 11} width={22} height={22} rx={6} />))}
      {[...filled].filter((key) => !chained.has(key)).map((key) => {
        const [table, slot] = key.split("-").map(Number);
        return <circle key={key} className="fl lit" cx={at(table, slot).x} cy={at(table, slot).y} r={8} />;
      })}
      {chain.slice(0, -1).map((link, k) => <circle key={k} className="fl lit a-s" cx={at(link.table, link.slot).x} cy={at(link.table, link.slot).y} r={8} {...script.play(move(at(link.table, link.slot), at(chain[k + 1].table, chain[k + 1].slot), time(k + 1)))} />)}
      <circle className="hot a-s" cx={at(0, chain[0].slot).x} cy={22} r={5} {...script.play([{ at: 0, o: 0 }, { at: 0.08, x: 0, y: 0, o: 0 }, { at: 0.1, x: 0, y: 0, o: 1 }, { at: time(0), x: 0, y: at(0, chain[0].slot).y - 22, o: 1 }, { at: 0.93, x: 0, y: at(0, chain[0].slot).y - 22, o: 1 }, { at: 0.97, o: 0, x: 0, y: at(0, chain[0].slot).y - 22 }])} />
    </>
  );
};

/** Each node scores the key and the highest score wins; when the winner leaves, the key moves to the runner-up and nothing else is disturbed. */
export const hashRendezvous: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const nodes = int(5, 6);
  const pitch = 204 / nodes;
  const x = (i: number) => 18 + i * pitch + pitch / 2;
  const scores = range(nodes).map(() => float(18, 64));
  const ranked = range(nodes).sort((a, b) => scores[b] - scores[a]);
  const [winner, runnerUp] = ranked;
  const floor = 112;
  const grow = (height: number): Stop[] => [{ at: 0, sy: 0.001, y: height / 2, o: 1 }, { at: 0.08, sy: 0.001, y: height / 2, o: 1 }, { at: 0.24, sy: 1, y: 0, o: 1 }, { at: 0.93, sy: 1, y: 0, o: 1 }, { at: 0.97, sy: 1, y: 0, o: 0 }];
  return (
    <>
      {script.sheet()}
      {range(nodes).map((i) => {
        const gone: Stop[] = [{ at: 0, sy: 0.001, y: scores[i] / 2, o: 1 }, { at: 0.08, sy: 0.001, y: scores[i] / 2, o: 1 }, { at: 0.24, sy: 1, y: 0, o: 1 }, { at: 0.55, sy: 1, y: 0, o: 1 }, { at: 0.6, sy: 1, y: 0, o: 0 }, { at: 0.97, sy: 1, y: 0, o: 0 }];
        return <rect key={i} className="fl a-s" x={x(i) - 9} y={floor - scores[i]} width={18} height={scores[i]} rx={4} {...script.play(i === winner ? gone : grow(scores[i]))} />;
      })}
      {range(nodes).map((i) => <circle key={i} className={i === winner ? "fl a-s" : "fl"} cx={x(i)} cy={floor + 12} r={5} {...(i === winner ? script.play([{ at: 0, o: 1 }, { at: 0.55, o: 1 }, { at: 0.6, o: 0.15 }, { at: 0.93, o: 0.15 }, { at: 0.97, o: 0 }], { rest: 0.15 }) : {})} />)}
      <rect className="hot a-s" x={x(winner) - 9} y={floor - scores[winner] - 3} width={18} height={4} rx={2} {...script.play(during(0.3, 0.52, 0.03), { rest: 0 })} />
      <rect className="hot a-s" x={x(runnerUp) - 9} y={floor - scores[runnerUp] - 3} width={18} height={4} rx={2} {...script.play(staysFrom(0.64))} />
      <circle className="hot" cx={120} cy={26} r={5} />
      <line className="ln a-s" x1={120} y1={32} x2={x(winner)} y2={floor - scores[winner] - 6} {...script.play(during(0.3, 0.52, 0.03), { rest: 0 })} />
      <line className="ln a-s" x1={120} y1={32} x2={x(runnerUp)} y2={floor - scores[runnerUp] - 6} {...script.play(staysFrom(0.64))} />
    </>
  );
};

/** Keys that collide in one bucket get a private second-level table sized so that, with the right hash, every one lands alone. */
export const hashPerfect: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const buckets = 5;
  const crowded = int(1, 3);
  const bucketX = (i: number) => 40 + i * 40;
  const cells = 9;
  const cellX = (i: number) => 120 + (i - (cells - 1) / 2) * 22;
  const targets: number[] = [];
  while (targets.length < 3) {
    const slot = int(0, cells - 1);
    if (!targets.includes(slot)) targets.push(slot);
  }
  targets.sort((a, b) => a - b);
  // Three keys share the bucket side by side: a small triangle around its centre.
  const seat = [{ x: -7, y: 4 }, { x: 0, y: -5 }, { x: 7, y: 4 }];
  return (
    <>
      {script.sheet()}
      {range(buckets).map((i) => <rect key={i} className={i === crowded ? "fl lit" : "fl"} x={bucketX(i) - 15} y={26} width={30} height={22} rx={5} />)}
      {range(buckets).filter((i) => i !== crowded).map((i) => <circle key={i} className="hot" cx={bucketX(i)} cy={37} r={3.5} />)}
      <circle className="ln wide a-s" cx={bucketX(crowded)} cy={37} r={9} {...script.play([{ at: 0, o: 0 }, { at: 0.1, o: 0.9, sx: 1.5, sy: 1.5 }, { at: 0.22, o: 0, sx: 2.4, sy: 2.4 }, { at: 0.26, o: 0.9, sx: 1.5, sy: 1.5 }, { at: 0.38, o: 0, sx: 2.4, sy: 2.4 }, { at: 1, o: 0 }], { rest: 0 })} />
      <line className="ln dash a-s" x1={bucketX(crowded)} y1={50} x2={120} y2={86} {...script.play(staysFrom(0.34))} />
      {range(cells).map((i) => <rect key={i} className="fl a-s" x={cellX(i) - 9} y={88} width={18} height={22} rx={4} {...script.play(staysFrom(0.34))} />)}
      {targets.map((slot, k) => <circle key={k} className="hot a-s" cx={bucketX(crowded) + seat[k].x} cy={37 + seat[k].y} r={3.5} {...script.play([{ at: 0, o: 0 }, { at: 0.06, x: 0, y: 0, o: 1 }, { at: 0.5, x: 0, y: 0, o: 1 }, { at: 0.72, x: cellX(slot) - bucketX(crowded) - seat[k].x, y: 99 - 37 - seat[k].y, o: 1 }, { at: 0.93, x: cellX(slot) - bucketX(crowded) - seat[k].x, y: 62 - seat[k].y, o: 1 }, { at: 0.97, o: 0 }] as Stop[])} />)}
    </>
  );
};
