import { range, type MotifDraw } from "./draw";
import { Script, choreograph, during, scene, staysFrom, step, type Placement, type Playback, type Point, type Stop } from "./script";

const WRITERS = ["var(--c)", "var(--c2)", "color-mix(in oklab, var(--c) 40%, var(--fg))"];
const tinted = (play: Playback, fill: string): Playback => ({ ...play, style: { ...play.style, fill } });

/** A dot that carries a message from one place to another during a short window. */
const message = (script: Script, from: Point, to: Point, start: number, length = 0.07): Playback => script.play([{ at: 0, o: 0 }, { at: start, x: 0, y: 0, o: 0 }, { at: start + 0.012, x: 0, y: 0, o: 1 }, { at: start + length, x: to.x - from.x, y: to.y - from.y, o: 1 }, { at: start + length + 0.015, x: to.x - from.x, y: to.y - from.y, o: 0 }], { rest: 0 });

/** Each replica only ever raises its own slot; merging takes the larger value per slot, so every replica converges on the same total. */
export const crdtGCounter: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const replicas = 3;
  const state = range(replicas).map(() => range(replicas).map(() => 0));
  const timeline: { values: number[][]; from?: number; to?: number }[] = [{ values: state.map((row) => [...row]) }];
  for (let k = 0; k < 7; k++) {
    if (k % 3 === 2) {
      const from = int(0, replicas - 1);
      const to = (from + int(1, replicas - 1)) % replicas;
      state[to] = state[to].map((value, slot) => Math.max(value, state[from][slot]));
      timeline.push({ values: state.map((row) => [...row]), from, to });
    } else {
      const who = int(0, replicas - 1);
      state[who][who] += int(1, 2);
      timeline.push({ values: state.map((row) => [...row]) });
    }
  }
  for (let from = 0; from < replicas; from++) for (let to = 0; to < replicas; to++) if (from !== to) {
    state[to] = state[to].map((value, slot) => Math.max(value, state[from][slot]));
    timeline.push({ values: state.map((row) => [...row]), from, to });
  }
  const peak = Math.max(...state.flat());
  const unit = 52 / peak;
  const columnX = (replica: number, slot: number) => 36 + replica * 70 + slot * 14;
  const at = (k: number) => step(k, timeline.length, 0.06, 0.88);
  const floor = 116;
  return (
    <>
      {script.sheet()}
      {range(replicas).map((replica) => <rect key={replica} className="fl dashbox" x={columnX(replica, 0) - 7} y={44} width={replicas * 14 + 0} height={floor - 40} rx={7} />)}
      {range(replicas).flatMap((replica) => range(replicas).map((slot) => {
        const height = Math.max(unit * peak, 1);
        const stops: Stop[] = timeline.flatMap(({ values }, k) => {
          const scale = Math.max(values[replica][slot] / peak, 0.001);
          const pose = { sy: scale, y: (height * (1 - scale)) / 2, o: 1 };
          return [{ at: at(k), ...pose }, { at: at(k) + 0.02, ...pose }];
        });
        return <rect key={`${replica}-${slot}`} className="a-s" x={columnX(replica, slot) - 5} y={floor - height} width={10} height={height} rx={3} {...tinted(script.play([{ at: 0, sy: 0.001, y: height / 2, o: 1 }, ...stops, { at: 0.93, sy: stops[stops.length - 1].sy, y: stops[stops.length - 1].y, o: 1 }, { at: 0.97, sy: stops[stops.length - 1].sy, y: stops[stops.length - 1].y, o: 0 }]), WRITERS[slot])} />;
      }))}
      {timeline.map(({ from, to }, k) => from !== undefined && to !== undefined && <circle key={k} className="hot a-s" cx={columnX(from, 1)} cy={38} r={3.5} {...message(script, { x: columnX(from, 1), y: 38 }, { x: columnX(to, 1), y: 38 }, at(k) - 0.05, 0.05)} />)}
    </>
  );
};

/** Concurrent writes are ordered by timestamp, so when the replicas exchange them the latest write wins everywhere. */
export const crdtLwwRegister: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const spots: Point[] = [{ x: 44, y: 60 }, { x: 120, y: 60 }, { x: 196, y: 60 }];
  const writes = [{ replica: 0, stamp: int(2, 4), at: 0.14 }, { replica: 2, stamp: int(5, 8), at: 0.24 }, { replica: 1, stamp: int(1, 2), at: 0.34 }];
  const winner = writes.reduce((best, write) => (write.stamp > best.stamp ? write : best));
  const mergeAt = 0.62;
  return (
    <>
      {script.sheet()}
      {spots.map((spot, i) => <rect key={i} className="fl" x={spot.x - 26} y={spot.y - 22} width={52} height={44} rx={9} />)}
      {writes.map((write, k) => {
        const spot = spots[write.replica];
        const life = write === winner ? staysFrom(write.at) : during(write.at, mergeAt + 0.1, 0.03);
        return <rect key={k} className="a-s" x={spot.x - 20} y={spot.y - 16} width={40} height={32} rx={6} {...tinted(script.play(life), WRITERS[k])} />;
      })}
      {spots.map((spot, i) => i !== winner.replica && <rect key={i} className="a-s" x={spot.x - 20} y={spot.y - 16} width={40} height={32} rx={6} {...tinted(script.play(staysFrom(mergeAt + 0.1)), WRITERS[writes.indexOf(winner)])} />)}
      {writes.map((write, k) => <rect key={k} className="fl lit a-s" x={spots[write.replica].x - 18} y={92} width={36} height={4 + write.stamp * 2.5} rx={2} {...script.play(staysFrom(write.at))} />)}
      {spots.map((spot, i) => i !== winner.replica && <circle key={i} className="hot a-s" cx={spots[winner.replica].x} cy={spots[winner.replica].y} r={3.5} {...message(script, spots[winner.replica], spot, mergeAt, 0.1)} />)}
    </>
  );
};

/** Removing an element deletes only the tags that were seen, so an add that happened concurrently elsewhere survives the merge. */
export const crdtOrSet: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const top = 46;
  const bottom = 100;
  const [first, second] = [88, 156];
  const chip = (x: number, y: number, tag: number, life: Stop[]) => <rect key={`${x}-${y}`} className="a-s" x={x - 20} y={y - 13} width={40} height={26} rx={6} {...tinted(script.play(life), WRITERS[tag])} />;
  const strike = (x: number, y: number, from: number) => <line key={`s${x}-${y}`} className="ln wide a-s" x1={x - 24} y1={y} x2={x + 24} y2={y} {...script.play(during(from, from + 0.07, 0.02), { rest: 0 })} />;
  return (
    <>
      {script.sheet()}
      {[top, bottom].map((y) => <rect key={y} className="fl dashbox" x={30} y={y - 20} width={180} height={40} rx={10} />)}
      {chip(first, top, 0, during(0.1, 0.52, 0.03))}
      {chip(first, bottom, 0, during(0.28, 0.7, 0.03))}
      {chip(second, bottom, 1, staysFrom(0.46))}
      {chip(second, top, 1, staysFrom(0.78))}
      {strike(first, top, 0.5)}
      {strike(first, bottom, 0.68)}
      <circle className="hot a-s" cx={first} cy={top} r={3.5} {...message(script, { x: first, y: top }, { x: first, y: bottom }, 0.2)} />
      <circle className="ln wide a-s" cx={first} cy={top} r={4} {...message(script, { x: first, y: top }, { x: first, y: bottom }, 0.56)} />
      <circle className="hot a-s" cx={second} cy={bottom} r={3.5} {...message(script, { x: second, y: bottom }, { x: second, y: top }, 0.7)} />
    </>
  );
};

/** Concurrent inserts at the same spot are given a fixed order by their ids, so both replicas end up with the same text. */
export const crdtSequence: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const rows = [46, 100];
  const slotX = (slot: number): number => 34 + slot * 34;
  const ids = 5;
  const rowSnapshots = (row: number, inserted: number): Placement[][] => {
    const place = (order: number[]): Placement[] => range(ids).map((id) => (order.includes(id) ? { x: slotX(order.indexOf(id)), y: rows[row] } : undefined));
    const stages = [place([0, 1, 2]), place([0, inserted, 1, 2]), place([0, 3, 4, 1, 2])];
    return [stages[0], stages[0], stages[1], stages[1], stages[2], stages[2]];
  };
  const upperMoves = choreograph(script, rowSnapshots(0, 3));
  const lowerMoves = choreograph(script, rowSnapshots(1, 4));
  const look = (id: number) => (id < 3 ? "fl" : "fl lit");
  return (
    <>
      {script.sheet()}
      {rows.map((y) => <rect key={y} className="fl dashbox" x={12} y={y - 20} width={216} height={40} rx={10} />)}
      {[upperMoves, lowerMoves].map((moves, row) => moves.map(({ base, play }, id) => <rect key={`${row}-${id}`} className={`${look(id)} a-s`} x={base.x - 13} y={base.y - 13} width={26} height={26} rx={6} {...(id >= 3 ? tinted(play, WRITERS[id - 3]) : play)} />))}
      <circle className="hot a-s" cx={slotX(1)} cy={rows[0]} r={3.5} {...message(script, { x: slotX(1), y: rows[0] }, { x: slotX(1), y: rows[1] }, 0.5)} />
      <circle className="hot a-s" cx={slotX(2)} cy={rows[1]} r={3.5} {...message(script, { x: slotX(2), y: rows[1] }, { x: slotX(2), y: rows[0] }, 0.52)} />
    </>
  );
};

/** Each message carries the sender's clock, so an event is known to follow another only if a chain of messages leads between them. */
export const crdtVectorClocks: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const lanes = [36, 76, 116];
  const events = range(3).flatMap((lane) => range(4).map((index) => ({ lane, index, x: 36 + index * 50 + lane * 12 })));
  const eventAt = (lane: number, index: number) => events.find((event) => event.lane === lane && event.index === index) as (typeof events)[number];
  const links: { from: (typeof events)[number]; to: (typeof events)[number] }[] = [];
  for (let k = 0; k < 4; k++) {
    const from = eventAt(int(0, 2), int(0, 2));
    const lane = (from.lane + int(1, 2)) % 3;
    const to = events.filter((event) => event.lane === lane && event.x > from.x + 8)[0];
    if (to && !links.some((link) => link.to === to)) links.push({ from, to });
  }
  const origin = eventAt(0, 0);
  const caused = new Set([origin]);
  for (const event of [...events].sort((a, b) => a.x - b.x)) {
    const before = events.find((other) => other.lane === event.lane && other.index === event.index - 1);
    if ((before && caused.has(before)) || links.some((link) => link.to === event && caused.has(link.from))) caused.add(event);
  }
  const at = (event: (typeof events)[number]) => 0.1 + ((event.x - origin.x) / 190) * 0.66;
  return (
    <>
      {script.sheet()}
      {lanes.map((y) => <line key={y} className="ln faint" x1={20} y1={y} x2={222} y2={y} />)}
      {links.map(({ from, to }, k) => <line key={k} className="ln dash" x1={from.x} y1={lanes[from.lane]} x2={to.x} y2={lanes[to.lane]} />)}
      {links.filter(({ from }) => caused.has(from)).map(({ from, to }, k) => <line key={k} className="trace a-s" x1={from.x} y1={lanes[from.lane]} x2={to.x} y2={lanes[to.lane]} {...script.play(staysFrom(at(from)))} />)}
      {events.map((event) => <circle key={`${event.lane}-${event.index}`} className="fl" cx={event.x} cy={lanes[event.lane]} r={6} />)}
      {events.filter((event) => caused.has(event)).map((event) => <circle key={`${event.lane}-${event.index}`} className="fl lit a-s" cx={event.x} cy={lanes[event.lane]} r={6} {...script.play(staysFrom(at(event)))} />)}
      <circle className="hot" cx={origin.x} cy={lanes[0]} r={3.2} />
      {events.filter((event) => !caused.has(event)).map((event) => <circle key={`${event.lane}-${event.index}`} className="ln a-s" cx={event.x} cy={lanes[event.lane]} r={6} {...script.play(during(0.78, 0.9, 0.03), { rest: 0 })} />)}
    </>
  );
};
