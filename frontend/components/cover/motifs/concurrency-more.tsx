import { range, type MotifDraw } from "./draw";
import { Script, during, staysFrom } from "./script";
import { beat, box, disc, glow, line, outline, pop, pulses, spans, spread, until, way, type Way } from "./story";

/** Many readers may hold the lock together; a writer waits for them to leave and then has the resource to itself. */
export const concRwLock: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const lanes = [42, 75, 108];
  return (
    <>
      {script.sheet()}
      {box(130, 50, 62, 52, { cls: "fl dashbox" })}
      {box(130, 50, 62, 52, { cls: "band", play: script.play(glow(0.56, 0.74), { rest: 0.9 }) })}
      {lanes.map((y, i) => disc(24, y, 5, { key: i, cls: "fl lit", play: script.play(way([[24, y, 0.06 + i * 0.03], [150 + i * 8, 62 + i * 14, 0.2 + i * 0.03], [150 + i * 8, 62 + i * 14, 0.42], [216, y, 0.52]], 0.55)) }))}
      {disc(24, 130, 7, { cls: "hot", play: script.play(way([[24, 125, 0.1], [110, 125, 0.28], [110, 125, 0.42], [160, 76, 0.58], [160, 76, 0.72], [216, 125, 0.84]], 0.88)) })}
      {lanes.map((y, i) => disc(24, y, 5, { key: `b${i}`, cls: "fl lit", play: script.play(way([[24, y, 0.74 + i * 0.03], [150 + i * 8, 62 + i * 14, 0.84 + i * 0.03]])) }))}
    </>
  );
};

/** A semaphore hands out a fixed number of permits: only that many threads are inside at once and the rest queue up. */
export const concSemaphore: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const permits = 3;
  const threads = 6;
  const free = range(permits).map(() => 0);
  const entries = range(threads).map((i) => {
    const slot = free.indexOf(Math.min(...free));
    const enter = Math.max(0.14 + (i < permits ? i * 0.04 : 0), free[slot]);
    const leave = enter + 0.22 + int(0, 2) * 0.02;
    free[slot] = leave + 0.02;
    return { slot, enter, leave };
  });
  const slotY = (slot: number) => 50 + slot * 26;
  return (
    <>
      {script.sheet()}
      {box(110, 32, 60, 86, { cls: "fl dashbox" })}
      {range(permits).map((j) => disc(94, slotY(j), 3, { key: j, cls: "fl" }))}
      {entries.map(({ slot, enter, leave }, i) => <g key={i}>
        {disc(30 + (i % 3) * 16, 40 + Math.floor(i / 3) * 70, 5.5, { cls: "fl lit", play: script.play(way([[30 + (i % 3) * 16, 40 + Math.floor(i / 3) * 70, 0.06], [30 + (i % 3) * 16, 40 + Math.floor(i / 3) * 70, enter - 0.04], [140, slotY(slot), enter + 0.04], [140, slotY(slot), leave], [216, slotY(slot), leave + 0.08]], leave + 0.1)) })}
        {disc(94, slotY(slot), 3, { cls: "hot", play: script.play(during(enter, leave, 0.02), { rest: 0.1 }) })}
      </g>)}
    </>
  );
};

/** Threads that reach the barrier first stop and wait; only when the last one arrives do they all run on together. */
export const concBarrier: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const lanes = [36, 63, 90, 117];
  const arrival = lanes.map((_, i) => 0.2 + ((i * 37) % 4) * 0.1);
  const release = Math.max(...arrival) + 0.04;
  return (
    <>
      {script.sheet()}
      {line(152, 24, 152, 130, { cls: "ln wide", play: script.play(until(release)) })}
      {line(152, 24, 152, 130, { cls: "ln dash", play: script.play(staysFrom(release + 0.02), { rest: 0.9 }) })}
      {lanes.map((y, i) => line(20, y, 220, y, { key: i, cls: "ln faint" }))}
      {lanes.map((y, i) => disc(24, y, 6, { key: i, cls: "hot", play: script.play(way([[24, y, 0.06], [144, y, arrival[i]], [144, y, release], [212, y, release + 0.16]], 0.88)) }))}
    </>
  );
};

/** A thread that finds nothing to do goes to sleep on a condition and is woken by whoever makes it true. */
export const concCondvar: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  return (
    <>
      {script.sheet()}
      {box(24, 52, 56, 46, { cls: "fl lit" })}
      {box(24, 52, 56, 46, { cls: "fl dashbox", play: script.play(during(0.26, 0.62, 0.03), { rest: 0.3 }) })}
      {box(104, 62, 32, 26, { cls: "fl" })}
      {box(160, 52, 56, 46, { cls: "fl lit" })}
      {disc(120, 75, 6, { cls: "fl", play: script.play(until(0.4)) })}
      {disc(120, 75, 6, { cls: "hot", play: script.play(staysFrom(0.44), { rest: 0.9 }) })}
      {disc(52, 75, 4, { cls: "hot", play: script.play(way([[52, 75, 0.08], [112, 75, 0.14], [52, 75, 0.24]], 0.26)) })}
      {disc(188, 75, 5, { cls: "hot", play: script.play(way([[188, 75, 0.3], [128, 75, 0.42]], 0.44)) })}
      {outline("M180 56 Q120 10 62 54", { cls: "ln dash", play: script.play(glow(0.5, 0.64), { rest: 0.3 }) })}
      {disc(52, 75, 4, { cls: "hot", play: script.play(way([[52, 75, 0.7], [112, 75, 0.78], [52, 75, 0.88]], 0.9)) })}
    </>
  );
};

/** A fixed set of workers pulls tasks from a shared queue, so work starts as soon as any worker is free. */
export const concThreadPool: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const workers = 3;
  const tasks = 7;
  const xs = spread(workers, 40, 200);
  const free = range(workers).map(() => 0.1);
  const plan = range(tasks).map((i) => {
    const w = free.indexOf(Math.min(...free));
    const start = Math.max(0.1 + i * 0.01, free[w]);
    const end = start + 0.2 + int(0, 2) * 0.03;
    free[w] = end + 0.02;
    return { w, start, end };
  });
  const queueX = (i: number) => 28 + (i % 7) * 30;
  return (
    <>
      {script.sheet()}
      {xs.map((x, w) => box(x - 24, 76, 48, 36, { key: w }))}
      {plan.map(({ w, start, end }, i) => <g key={i}>
        {box(xs[w] - 24, 76, 48, 36, { cls: "fl lit", play: script.play(during(start, end, 0.02), { rest: 0.1 }) })}
        {disc(queueX(i), 34, 6, { cls: "hot", play: script.play(way([[queueX(i), 34, 0.06], [queueX(i), 34, start - 0.03], [xs[w], 94, start + 0.03], [xs[w], 94, end], [xs[w], 126, end + 0.05]], end + 0.06)) })}
      </g>)}
    </>
  );
};

/** An idle worker takes work from the far end of a busy worker's queue, while the busy one keeps using its own end. */
export const concWorkStealing: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const tasks = 6;
  const xs = spread(tasks, 30, 210);
  const stolen = [0, 1];
  const popped = [5, 4, 3];
  return (
    <>
      {script.sheet()}
      {line(20, 62, 220, 62, { cls: "ln faint" })}
      {line(20, 114, 220, 114, { cls: "ln faint" })}
      {xs.map((x, i) => {
        const steal = stolen.indexOf(i);
        const own = popped.indexOf(i);
        const route: Way[] = steal >= 0 ? [[x, 42, 0.06], [x, 42, 0.22 + steal * 0.26], [xs[1 + steal], 96, 0.34 + steal * 0.26]] : [[x, 42, 0.06], [x, 42, 0.18 + own * 0.2]];
        const leaves = steal >= 0 ? 0.5 + steal * 0.26 : own >= 0 ? 0.28 + own * 0.2 : undefined;
        return box(x - 12, 30, 24, 24, { key: i, cls: steal >= 0 ? "fl lit" : "fl", play: script.play(way(route, leaves)) });
      })}
      {disc(60, 96, 6, { cls: "fl dashbox", play: script.play(until(0.3)) })}
      {disc(xs[5], 76, 4, { cls: "hot", play: script.play(way([[xs[5], 76, 0.12], [xs[3], 76, 0.7]], 0.74)) })}
    </>
  );
};

/** A job splits into parts that run side by side, and the partial results are joined back into one answer. */
export const concForkJoin: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const leaves = [34, 58, 92, 116];
  const middle = [46, 104];
  return (
    <>
      {script.sheet()}
      {middle.map((y, i) => <g key={i}>{line(28, 75, 68, y, { cls: "ln faint" })}{line(68, y, 112, leaves[i * 2], { cls: "ln faint" })}{line(68, y, 112, leaves[i * 2 + 1], { cls: "ln faint" })}{line(128, leaves[i * 2], 172, y, { cls: "ln faint" })}{line(128, leaves[i * 2 + 1], 172, y, { cls: "ln faint" })}{line(172, y, 212, 75, { cls: "ln faint" })}</g>)}
      {leaves.map((y, i) => box(112, y - 8, 16, 16, { key: i, cls: "fl lit", play: script.play(glow(0.42 + i * 0.03, 0.54 + i * 0.03), { rest: 0.9 }) }))}
      {[[28, 75, 8], [212, 75, 8], ...middle.flatMap((y) => [[68, y, 6], [172, y, 6]])].map(([x, y, r], i) => disc(x, y, r, { key: i, cls: "fl lit" }))}
      {leaves.map((y, i) => disc(28, 75, 4, { key: i, cls: "hot", play: script.play(way([[28, 75, 0.08], [68, middle[i >> 1], 0.2], [112, y, 0.3]], 0.34)) }))}
      {leaves.map((y, i) => disc(128, y, 4, { key: `j${i}`, cls: "hot", play: script.play(way([[128, y, 0.58], [172, middle[i >> 1], 0.7], [212, 75, 0.82]], 0.86)) }))}
    </>
  );
};

/** Several producers send into one channel and a single consumer receives their messages in the order they arrived. */
export const concMpsc: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const lanes = [40, 75, 110];
  const count = 7;
  const senders = range(count).map(() => int(0, 2));
  return (
    <>
      {script.sheet()}
      {lanes.map((y, i) => <g key={i}>{box(18, y - 9, 22, 18, { cls: "fl lit" })}{line(40, y, 104, 75, { cls: "ln faint" })}</g>)}
      {line(104, 64, 168, 64)}
      {line(104, 86, 168, 86)}
      {box(172, 56, 40, 38, { cls: "fl lit" })}
      {senders.map((lane, i) => {
        const t = beat(i, count, 0.06, 0.66);
        return disc(44, lanes[lane], 4.5, { key: i, cls: i % 2 ? "hot" : "fl lit", play: script.play(way([[44, lanes[lane], t], [104, 75, t + 0.1], [150, 75, t + 0.16], [190, 75, t + 0.22]], t + 0.24)) });
      })}
    </>
  );
};

/** Actors never share state: each has a mailbox, handles one message at a time, and talks to others only by sending. */
export const concActor: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const actors = [{ x: 120, y: 38 }, { x: 56, y: 100 }, { x: 184, y: 100 }];
  const messages: Array<[number, number, number]> = [[0, 1, 0.1], [1, 2, 0.28], [0, 2, 0.34], [2, 0, 0.52], [1, 0, 0.58], [0, 1, 0.74]];
  return (
    <>
      {script.sheet()}
      {[[0, 1], [1, 2], [2, 0]].map(([a, b]) => line(actors[a].x, actors[a].y, actors[b].x, actors[b].y, { key: `${a}${b}`, cls: "ln faint" }))}
      {actors.map((a, i) => <g key={i}>{disc(a.x, a.y, 15, { cls: "fl lit" })}{box(a.x + 20, a.y - 8, 26, 16)}</g>)}
      {messages.map(([from, to, at], i) => <g key={i}>
        {disc(actors[from].x, actors[from].y, 4, { cls: "hot", play: script.play(way([[actors[from].x, actors[from].y, at], [actors[to].x + 33, actors[to].y, at + 0.12]], at + 0.13)) })}
        {disc(actors[to].x + 33, actors[to].y, 4, { cls: "hot", play: script.play(during(at + 0.12, at + 0.24, 0.015), { rest: 0.1 }) })}
        {disc(actors[to].x, actors[to].y, 15, { cls: "ln", play: script.play(glow(at + 0.2, at + 0.3), { rest: 0.1 }) })}
      </g>)}
    </>
  );
};

/** One thread serves everything: it spins round a loop, picking up each event that is ready and running its callback to the end. */
export const concEventLoop: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const centre = { x: 120, y: 66 };
  const radius = 30;
  const around = (turn: number): Way => [centre.x + Math.cos(turn * Math.PI * 2 - Math.PI / 2) * radius, centre.y + Math.sin(turn * Math.PI * 2 - Math.PI / 2) * radius, 0];
  const laps = 2;
  const steps = range(laps * 8 + 1).map((k): Way => {
    const [x, y] = around((k % 8) / 8);
    return [x, y, 0.08 + (k / (laps * 8)) * 0.78];
  });
  const sources = [50, 120, 190];
  const events = [{ source: 0, at: 0.14 }, { source: 2, at: 0.3 }, { source: 1, at: 0.46 }, { source: 0, at: 0.62 }];
  return (
    <>
      {script.sheet()}
      {disc(centre.x, centre.y, radius, { cls: "ln faint" })}
      {sources.map((x, i) => <g key={i}>{box(x - 16, 112, 32, 14, { cls: "fl" })}</g>)}
      {events.map(({ source, at }, i) => <g key={i}>
        {disc(sources[source], 108, 4, { cls: "hot", play: script.play(way([[sources[source], 108, at], [centre.x, centre.y + 14, at + 0.1]], at + 0.11)) })}
        {disc(centre.x, centre.y, 11, { cls: "fl lit", play: script.play(during(at + 0.1, at + 0.2, 0.015), { rest: 0.1 }) })}
      </g>)}
      {disc(steps[0][0], steps[0][1], 5, { cls: "hot", play: script.play(way(steps, 0.9)) })}
    </>
  );
};

/** A spinning thread keeps polling the lock in a tight loop, burning its time slice, until the holder lets go. */
export const concSpinlock: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const release = 0.56;
  return (
    <>
      {script.sheet()}
      {box(104, 56, 32, 38, { cls: "fl" })}
      {box(104, 56, 32, 38, { cls: "band", play: script.play(glow(0.1, release), { rest: 0.3 }) })}
      {disc(30, 40, 7, { cls: "hot", play: script.play(way([[30, 40, 0.06], [120, 75, 0.14], [120, 75, release], [216, 40, release + 0.1]], 0.7)) })}
      {disc(40, 110, 8, { cls: "fl lit" })}
      {range(8).map((k) => disc(40 + Math.cos((k / 8) * Math.PI * 2) * 17, 110 + Math.sin((k / 8) * Math.PI * 2) * 17, 2.6, { key: k, cls: "hot", play: script.play(spans(range(5).map((lap): [number, number] => [0.16 + (lap * 8 + k) * 0.01, 0.16 + (lap * 8 + k) * 0.01 + 0.012]), 0.004), { rest: 0.1 }) }))}
      {disc(40, 110, 7, { cls: "hot", play: script.play(way([[40, 110, 0.62], [120, 75, 0.7], [216, 110, 0.86]], 0.88)) })}
    </>
  );
};

/** A low-priority thread holds a lock the high-priority one needs, and a medium one keeps pre-empting it, so the urgent work waits longest. */
export const concPriorityInversion: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const lanes = { high: 40, medium: 75, low: 110 };
  const bar = (y: number, from: number, to: number, cls: string) => box(24 + from * 190, y - 8, (to - from) * 190, 16, { cls, play: script.play(staysFrom(from), { rest: 0.9 }) });
  return (
    <>
      {script.sheet()}
      {Object.values(lanes).map((y, i) => line(20, y, 220, y, { key: i, cls: "ln faint" }))}
      {bar(lanes.low, 0.06, 0.2, "fl lit")}
      {bar(lanes.high, 0.2, 0.7, "fl dashbox")}
      {bar(lanes.medium, 0.24, 0.56, "fl lit")}
      {bar(lanes.low, 0.58, 0.68, "fl lit")}
      {bar(lanes.high, 0.7, 0.86, "hot")}
      {box(24 + 0.06 * 190, lanes.low - 14, 0.62 * 190, 4, { cls: "band", play: script.play(staysFrom(0.1), { rest: 0.9 }) })}
    </>
  );
};

/** Each philosopher needs both neighbouring forks to eat, so only non-adjacent ones can eat at the same time. */
export const concDiningPhilosophers: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const centre = { x: 120, y: 76 };
  const at = (turn: number, radius: number) => ({ x: centre.x + Math.cos(turn * Math.PI * 2 - Math.PI / 2) * radius, y: centre.y + Math.sin(turn * Math.PI * 2 - Math.PI / 2) * radius });
  const seats = 5;
  const rounds = [[0, 2], [1, 3], [2, 4], [3, 0]];
  const when = (round: number) => 0.1 + round * 0.2;
  const forkRest = (f: number) => at((f + 0.5) / seats, 33);
  const forkWays = range(seats).map((f) => {
    const route: Way[] = [[forkRest(f).x, forkRest(f).y, 0.06]];
    rounds.forEach((eaters, r) => {
      const user = eaters.find((p) => p === f || p === (f + 1) % seats);
      if (user !== undefined) {
        const near = at(user / seats, 33);
        route.push([forkRest(f).x, forkRest(f).y, when(r)], [(near.x + forkRest(f).x) / 2, (near.y + forkRest(f).y) / 2, when(r) + 0.04], [(near.x + forkRest(f).x) / 2, (near.y + forkRest(f).y) / 2, when(r) + 0.13], [forkRest(f).x, forkRest(f).y, when(r) + 0.17]);
      }
    });
    return route;
  });
  return (
    <>
      {script.sheet()}
      {disc(centre.x, centre.y, 19, { cls: "ln faint" })}
      {range(seats).map((p) => disc(at(p / seats, 45).x, at(p / seats, 45).y, 10, { key: p, cls: "fl lit" }))}
      {range(seats).map((p) => disc(at(p / seats, 45).x, at(p / seats, 45).y, 10, { key: `e${p}`, cls: "hot", play: script.play(spans(rounds.flatMap((eaters, r): Array<[number, number]> => (eaters.includes(p) ? [[when(r) + 0.04, when(r) + 0.15]] : []))), { rest: 0.1 }) }))}
      {forkWays.map((route, f) => disc(route[0][0], route[0][1], 3, { key: f, cls: "hot", play: script.play(way(route), { rest: 0.9 }) }))}
    </>
  );
};

/** Each core buffers its own stores, so both threads can read the old values before either write has reached memory. */
export const concMemoryOrdering: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const cores = [24, 184];
  const cellY = [60, 88];
  return (
    <>
      {script.sheet()}
      {box(96, 40, 48, 70, { cls: "fl" })}
      {cellY.map((y, i) => box(104, y - 10, 32, 20, { key: i, cls: "fl dashbox" }))}
      {cellY.map((y, i) => box(104, y - 10, 32, 20, { key: `w${i}`, cls: "fl lit", play: script.play(staysFrom(0.62 + i * 0.04), { rest: 0.9 }) }))}
      {cores.map((x, i) => <g key={i}>
        {box(x, 28, 32, 36, { cls: "fl lit" })}
        {box(x, 96, 32, 22, { cls: "fl dashbox" })}
        {disc(x + 10, 46, 4, { cls: "hot", play: script.play(way([[x + 10, 46, 0.1], [x + 16, 107, 0.22], [x + 16, 107, 0.54], [120, cellY[i], 0.64]], 0.68)) })}
        {disc(x + 22, 46, 4, { cls: "fl", play: script.play(way([[x + 22, 46, 0.3], [120, cellY[1 - i], 0.4], [x + 22, 46, 0.5]], 0.52)) })}
      </g>)}
    </>
  );
};

/** Two threads each read the counter, add one, and write back: the second write overwrites the first, so one increment is lost. */
export const concLostUpdate: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const threads = [40, 200];
  return (
    <>
      {script.sheet()}
      {range(3).map((i) => box(104, 100 - i * 28, 32, 22, { key: i, cls: i === 2 ? "fl dashbox" : "fl" }))}
      {box(104, 100, 32, 22, { cls: "fl lit" })}
      {box(104, 72, 32, 22, { cls: "fl lit", play: script.play(staysFrom(0.5), { rest: 0.9 }) })}
      {[[114, 49, 126, 61], [126, 49, 114, 61]].map(([x1, y1, x2, y2], i) => line(x1, y1, x2, y2, { key: i, cls: "ln wide hot", play: script.play(glow(0.68, 0.93), { rest: 0.9 }) }))}
      {threads.map((x, i) => <g key={i}>
        {box(x - 20, 56, 40, 40, { cls: "fl lit" })}
        {disc(120, 111, 4, { cls: "hot", play: script.play(way([[120, 111, 0.1 + i * 0.04], [x, 76, 0.24 + i * 0.04], [x, 76, 0.36], [120, 83, 0.5 + i * 0.1]], 0.54 + i * 0.1)) })}
        {disc(x, 76, 10, { cls: "ln", play: script.play(glow(0.3, 0.4), { rest: 0.1 }) })}
      </g>)}
    </>
  );
};

/** Readers keep using the old version while a writer prepares a new one; the pointer is swapped, and the old copy is freed once the last reader leaves. */
export const concRcu: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const swap = 0.46;
  return (
    <>
      {script.sheet()}
      {disc(120, 32, 8, { cls: "fl lit" })}
      {line(120, 40, 70, 82, { play: script.play(until(swap)) })}
      {line(120, 40, 170, 82, { play: script.play(staysFrom(swap + 0.02), { rest: 0.9 }) })}
      {box(44, 82, 52, 30, { cls: "fl lit", play: script.play([{ at: 0, o: 1 }, { at: 0.66, o: 1 }, { at: 0.7, o: 0 }], { rest: 0.3 }) })}
      {box(144, 82, 52, 30, { cls: "fl lit", play: script.play(pop(0.28), { rest: 0.9 }) })}
      {[[24, 126], [60, 130]].map(([x, y], i) => line(x, y, 70, 112, { key: i, cls: "ln dash", play: script.play(until(0.56 + i * 0.06)) }))}
      {[[216, 126], [176, 130]].map(([x, y], i) => line(x, y, 170, 112, { key: i, cls: "ln dash", play: script.play(staysFrom(0.5 + i * 0.1), { rest: 0.9 }) }))}
      {disc(120, 126, 6, { cls: "hot", play: script.play(way([[120, 126, 0.2], [150, 100, 0.34]], 0.4)) })}
    </>
  );
};

/** A select waits on several channels at once and takes whichever delivers first; the others are left for later. */
export const concSelect: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const lanes = [40, 75, 110];
  const winner = int(0, 2);
  const delays = lanes.map((_, i) => (i === winner ? 0.14 : 0.3 + i * 0.1));
  return (
    <>
      {script.sheet()}
      {lanes.map((y, i) => <g key={i}>{box(18, y - 9, 22, 18, { cls: "fl lit" })}{line(40, y, 164, 75, { cls: "ln faint" })}</g>)}
      {box(164, 56, 44, 38, { cls: "fl lit" })}
      {box(164, 56, 44, 38, { cls: "band", play: script.play(glow(delays[winner] + 0.18, 0.93), { rest: 0.9 }) })}
      {lanes.map((y, i) => disc(44, y, 5, { key: i, cls: i === winner ? "hot" : "fl", play: script.play(i === winner ? way([[44, y, delays[i]], [164, 75, delays[i] + 0.2], [190, 75, delays[i] + 0.26]], delays[i] + 0.28) : way([[44, y, delays[i]], [110, y + (75 - y) * 0.5, delays[i] + 0.16]], delays[i] + 0.16)) }))}
    </>
  );
};

/** Cancelling a parent task tells its children, and theirs in turn, to stop, so no orphaned work is left running. */
export const concCancellation: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const root = { x: 120, y: 30 };
  const kids = [60, 120, 180].map((x) => ({ x, y: 70 }));
  const grandkids = kids.flatMap((k) => [k.x - 20, k.x + 20].map((x) => ({ x, y: 112, parent: k })));
  const cancel = 0.34;
  const stop = (depth: number) => cancel + depth * 0.16;
  return (
    <>
      {script.sheet()}
      {kids.map((k, i) => line(root.x, root.y, k.x, k.y, { key: i, cls: "ln faint" }))}
      {grandkids.map((g, i) => line(g.parent.x, g.parent.y, g.x, g.y, { key: i, cls: "ln faint" }))}
      {kids.map((k, i) => line(root.x, root.y, k.x, k.y, { key: `c${i}`, cls: "ln wide hot", play: script.play(glow(stop(0), stop(1) - 0.02), { rest: 0.1 }) }))}
      {grandkids.map((g, i) => line(g.parent.x, g.parent.y, g.x, g.y, { key: `d${i}`, cls: "ln wide hot", play: script.play(glow(stop(1), stop(2) - 0.02), { rest: 0.1 }) }))}
      {[...kids.map((k) => ({ ...k, depth: 1 })), ...grandkids.map((g) => ({ ...g, depth: 2 }))].map((n, i) => <g key={i}>{disc(n.x, n.y, 9, { cls: "fl lit", play: script.play(until(stop(n.depth))) })}{disc(n.x, n.y, 9, { cls: "fl dashbox", play: script.play(staysFrom(stop(n.depth) + 0.02), { rest: 0.9 }) })}</g>)}
      {disc(root.x, root.y, 11, { cls: "fl lit" })}
      {disc(root.x, root.y, 11, { cls: "hot", play: script.play(glow(cancel - 0.04, 0.93), { rest: 0.9 }) })}
    </>
  );
};

/** One lock per group of buckets lets threads working on different groups run together, and only same-group threads collide. */
export const concLockStriping: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const buckets = 8;
  const xs = spread(buckets, 26, 214);
  const stripes = 4;
  return (
    <>
      {script.sheet()}
      {xs.map((x, i) => box(x - 10, 84, 20, 34, { key: i }))}
      {range(stripes).map((s) => box(xs[s * 2] - 12, 76, xs[s * 2 + 1] - xs[s * 2] + 24, 46, { key: s, cls: "fl dashbox" }))}
      {range(stripes).map((s) => disc((xs[s * 2] + xs[s * 2 + 1]) / 2, 66, 4.5, { key: s, cls: "hot", play: script.play(during(0.2 + s * 0.02, s === 1 ? 0.5 : 0.62, 0.02), { rest: 0.4 }) }))}
      {range(stripes).map((s) => disc(xs[s * 2], 30, 6, { key: s, cls: "hot", play: script.play(way([[xs[s * 2], 30, 0.12 + s * 0.02], [xs[s * 2], 101, 0.24 + s * 0.02], [xs[s * 2], 101, s === 1 ? 0.5 : 0.62], [xs[s * 2], 30, s === 1 ? 0.56 : 0.68]], 0.7)) }))}
      {disc(xs[3], 30, 6, { cls: "fl lit", play: script.play(way([[xs[3], 30, 0.26], [xs[3], 52, 0.32], [xs[3], 52, 0.5], [xs[3], 101, 0.58], [xs[3], 101, 0.8]], 0.84)) })}
    </>
  );
};

/** When many threads need a value that must be set up once, one of them does the work while the rest wait for its result. */
export const concOnce: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const lanes = [36, 63, 90, 117];
  const done = 0.54;
  return (
    <>
      {script.sheet()}
      {box(100, 44, 46, 62, { cls: "fl dashbox" })}
      {box(104, 80, 38, 20, { cls: "fl" })}
      {box(104, 80, 38, 20, { cls: "hot", play: script.play([{ at: 0, o: 0 }, { at: 0.16, o: 0 }, { at: done, o: 1 }, { at: 0.93, o: 1 }, { at: 0.97, o: 0 }], { rest: 0.9 }) })}
      {lanes.map((y, i) => disc(24, y, 6, { key: i, cls: i === 1 ? "hot" : "fl lit", play: script.play(i === 1 ? way([[24, y, 0.06], [124, 62, 0.16], [124, 62, done], [216, 62, done + 0.2]], 0.84) : way([[24, y, 0.08 + i * 0.02], [84, y, 0.2 + i * 0.02], [84, y, done + 0.02], [216, y, done + 0.2]], 0.84)) }))}
    </>
  );
};

/** Stages work on different items at once, so a long job finishes sooner than if each item went through every stage alone. */
export const concPipelineStages: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const stages = [64, 120, 176];
  const items = 6;
  const hop = 0.1;
  return (
    <>
      {script.sheet()}
      {line(20, 75, 220, 75, { cls: "ln faint" })}
      {stages.map((x, i) => box(x - 20, 55, 40, 40, { key: i, cls: "fl" }))}
      {range(items).map((i) => {
        const t = 0.06 + i * hop;
        return disc(22, 75, 6, { key: i, cls: i % 2 ? "hot" : "fl lit", play: script.play(way([[22, 75, t], [stages[0], 75, t + hop * 0.6], [stages[0], 75, t + hop], [stages[1], 75, t + hop * 1.6], [stages[1], 75, t + hop * 2], [stages[2], 75, t + hop * 2.6], [stages[2], 75, t + hop * 3], [218, 75, t + hop * 3.6]], t + hop * 3.7)) });
      })}
    </>
  );
};

/** Coroutines take turns by yielding: only one runs at a time, and each carries on from exactly where it stopped. */
export const concCoroutine: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const segments = 4;
  const xs = spread(segments, 34, 206);
  const turn = (lane: number, k: number) => 0.1 + (k * 2 + lane) * 0.1;
  return (
    <>
      {script.sheet()}
      {[48, 102].map((y, lane) => range(segments).map((k) => box(xs[k] - 18, y - 11, 36, 22, { key: `${lane}-${k}`, cls: "fl dashbox" })))}
      {[48, 102].map((y, lane) => range(segments).map((k) => box(xs[k] - 18, y - 11, 36, 22, { key: `${lane}-${k}`, cls: "fl lit", play: script.play(staysFrom(turn(lane, k)), { rest: 0.9 }) })))}
      {range(segments * 2 - 1).map((n) => {
        const fromX = xs[Math.floor(n / 2)];
        const toX = xs[Math.floor((n + 1) / 2)];
        const [fromY, toY] = n % 2 === 0 ? [59, 91] : [91, 59];
        return outline(`M${fromX} ${fromY} Q${(fromX + toX) / 2 + 10} 75 ${toX} ${toY}`, { key: n, cls: "ln dash", play: script.play(glow(0.1 + (n + 1) * 0.1 - 0.02, 0.1 + (n + 1) * 0.1 + 0.06), { rest: 0.1 }) });
      })}
      {disc(xs[0], 48, 4, { cls: "hot", play: script.play(way(range(segments * 2).map((n): Way => [xs[Math.floor(n / 2)], n % 2 ? 102 : 48, 0.1 + n * 0.1]), 0.9)) })}
    </>
  );
};

/** A thread-local variable gives each thread its own copy, so there is nothing to fight over, unlike one shared cell. */
export const concThreadLocal: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const rows = [40, 75, 110];
  return (
    <>
      {script.sheet()}
      {line(120, 24, 120, 126, { cls: "ln dash" })}
      {box(62, 60, 36, 30, { cls: "fl lit" })}
      {rows.map((y, i) => <g key={i}>{disc(24, y, 7, { cls: "fl" })}{line(31, y, 62, 75, { cls: "ln faint" })}{disc(146, y, 7, { cls: "fl" })}{box(184, y - 11, 32, 22, { cls: "fl" })}{line(153, y, 184, y, { cls: "ln faint" })}</g>)}
      {rows.map((y, i) => disc(46, y + (75 - y) * 0.5, 4, { key: i, cls: "hot", play: script.play(pulses(range(3).map((k) => 0.12 + k * 0.24), 0.04), { rest: 0.1 }) }))}
      {box(62, 60, 36, 30, { cls: "band", play: script.play(pulses(range(3).map((k) => 0.12 + k * 0.24), 0.08), { rest: 0.1 }) })}
      {rows.map((y, i) => range(3).map((k) => disc(190 + k * 10, y, 3, { key: `${i}-${k}`, cls: "hot", play: script.play(staysFrom(0.14 + i * 0.1 + k * 0.2), { rest: 0.9 }) })))}
    </>
  );
};

/** Adding cores speeds a job up only until its serial part dominates, so the gain flattens well below the core count. */
export const concAmdahl: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const fraction = float(0.1, 0.22);
  const cores = [1, 2, 3, 4, 5, 6, 7, 8];
  const speed = (n: number) => 1 / (fraction + (1 - fraction) / n);
  const xs = spread(cores.length, 26, 214);
  const unit = 9;
  return (
    <>
      {script.sheet()}
      {line(18, 122, 222, 122, { cls: "ln wide" })}
      {cores.map((n, i) => disc(xs[i], 122 - n * unit, 2.6, { key: i, cls: "fl" }))}
      {cores.map((n, i) => box(xs[i] - 8, 122 - speed(n) * unit, 16, speed(n) * unit, { key: i, cls: "fl lit", play: script.play(pop(beat(i, cores.length, 0.08, 0.7)), { rest: 0.9 }) }))}
      {line(18, 122 - (1 / fraction) * unit, 222, 122 - (1 / fraction) * unit, { cls: "ln dash" })}
    </>
  );
};

/** Many lightweight tasks are multiplexed onto a few OS threads: a task that blocks steps aside and another takes its place. */
export const concGreenThreads: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const carriers = [62, 108];
  const parked = spread(5, 34, 206);
  const route = (task: number): Way[] => {
    const lane = carriers[task % 2];
    const offset = 90 + (task % 3) * 10;
    return [[parked[task], 30, 0.06], [parked[task], 30, 0.12 + task * 0.1], [offset, lane, 0.2 + task * 0.1], [offset, lane, 0.3 + task * 0.1], [parked[task], 30, 0.4 + task * 0.1], [parked[task], 30, 0.5 + task * 0.1]];
  };
  return (
    <>
      {script.sheet()}
      {carriers.map((y, i) => box(60, y - 12, 120, 24, { key: i }))}
      {parked.map((x, i) => box(x - 14, 20, 28, 20, { key: i, cls: "fl dashbox" }))}
      {range(5).map((task) => disc(parked[task], 30, 7, { key: task, cls: task % 2 ? "fl lit" : "hot", play: script.play(way(route(task), 0.92)) }))}
    </>
  );
};
