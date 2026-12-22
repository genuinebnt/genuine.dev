import { range, type MotifDraw } from "./draw";
import { Script, during, staysFrom } from "./script";
import { beat, box, disc, glow, line, outline, pop, spread, until, way, type Way } from "./story";

/** When a random input makes a property fail, the framework shrinks it step by step to the smallest input that still fails. */
export const testPropertyShrink: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const count = 9;
  const xs = spread(count, 24, 216);
  const keep = [int(1, 3), int(5, 7)];
  const order = range(count).filter((i) => !keep.includes(i)).sort(() => float(-1, 1));
  return (
    <>
      {script.sheet()}
      {xs.map((x, i) => box(x - 9, 56, 18, 38, { key: i, cls: keep.includes(i) ? "hot" : "fl lit", play: keep.includes(i) ? undefined : script.play(until(beat(order.indexOf(i), order.length, 0.2, 0.7)), { rest: 0.1 }) }))}
      {keep.map((i) => box(xs[i] - 13, 52, 26, 46, { key: i, cls: "ln", play: script.play(glow(0.74, 0.93), { rest: 0.9 }) }))}
      {line(xs[0] - 9, 44, xs[count - 1] + 9, 44, { cls: "ln faint", play: script.play(until(0.72), { rest: 0.1 }) })}
      {line(xs[keep[0]] - 9, 44, xs[keep[1]] + 9, 44, { cls: "ln wide", play: script.play(staysFrom(0.74), { rest: 0.9 }) })}
    </>
  );
};

/** The tool makes small deliberate bugs, then runs the tests: a mutant the tests notice dies, one they miss survives. */
export const testMutation: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const lines = 5;
  const ys = range(lines).map((i) => 32 + i * 19);
  const survivors = new Set([int(0, lines - 1), int(0, lines - 1)]);
  return (
    <>
      {script.sheet()}
      {ys.map((y, i) => box(26, y - 6, 60 + ((i * 29) % 70), 12, { key: i, cls: "fl lit" }))}
      {ys.map((y, i) => {
        const t = beat(i, lines, 0.1, 0.5);
        const survives = survivors.has(i);
        return <g key={i}>
          {disc(196, y, 6, { cls: "hot", play: script.play(survives ? staysFrom(t) : during(t, t + 0.3, 0.02), { rest: survives ? 0.9 : 0.1 }) })}
          {!survives && <>{line(190, y - 6, 202, y + 6, { cls: "ln wide", play: script.play(staysFrom(t + 0.3), { rest: 0.9 }) })}{line(202, y - 6, 190, y + 6, { cls: "ln wide", play: script.play(staysFrom(t + 0.3), { rest: 0.9 }) })}</>}
          {survives && disc(196, y, 11, { cls: "ln dash", play: script.play(staysFrom(0.76), { rest: 0.9 }) })}
        </g>;
      })}
      {box(20, 24, 200, 8, { cls: "band", play: script.play(way([[20, 24, 0.5], [20, 112, 0.74]], 0.76)) })}
    </>
  );
};

/** A fuzzer feeds mutated inputs and keeps any that reach code no earlier input did, so coverage grows branch by branch. */
export const testFuzzCoverage: MotifDraw = ({ float }) => {
  const script = new Script(float(11, 14));
  const nodes = [[120, 30, -1], [76, 58, 0], [164, 58, 0], [50, 90, 1], [102, 90, 1], [138, 90, 2], [190, 90, 2], [38, 120, 3], [64, 120, 3], [112, 120, 4], [178, 120, 6], [202, 120, 6]];
  const found = [0, 2, 1, 5, 3, 6, 4, 9, 8, 11, 7, 10];
  const time = (n: number) => beat(found.indexOf(n), found.length, 0.08, 0.84);
  return (
    <>
      {script.sheet()}
      {nodes.map(([x, y, parent], i) => parent >= 0 && line(x, y, nodes[parent][0], nodes[parent][1], { key: i, cls: "ln faint" }))}
      {nodes.map(([x, y], i) => disc(x, y, 6, { key: i, cls: "fl dashbox" }))}
      {nodes.map(([x, y], i) => disc(x, y, 6, { key: `l${i}`, cls: "fl lit", play: script.play(staysFrom(time(i) + 0.02), { rest: 0.9 }) }))}
      {nodes.map(([x, y, parent], i) => parent >= 0 && line(x, y, nodes[parent][0], nodes[parent][1], { key: `h${i}`, cls: "ln wide hot", play: script.play(during(time(i) - 0.04, time(i) + 0.03, 0.01), { rest: 0.1 }) }))}
    </>
  );
};

/** A snapshot test compares fresh output with the stored copy and shows exactly where it differs, until someone approves the change. */
export const testSnapshot: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const bars = 7;
  const heights = range(bars).map(() => int(3, 8) * 8);
  const changed = int(1, bars - 2);
  const left = spread(bars, 26, 100);
  const right = spread(bars, 140, 214);
  const accept = 0.66;
  return (
    <>
      {script.sheet()}
      {line(120, 28, 120, 126, { cls: "ln dash" })}
      {range(bars).map((i) => box(left[i] - 5, 118 - heights[i], 10, heights[i], { key: i, cls: i === changed ? "fl dashbox" : "fl lit", play: i === changed ? script.play(until(accept)) : undefined }))}
      {box(left[changed] - 5, 118 - heights[changed] - 16, 10, heights[changed] + 16, { cls: "fl lit", play: script.play(staysFrom(accept + 0.04), { rest: 0.9 }) })}
      {range(bars).map((i) => box(right[i] - 5, 118 - heights[i] - (i === changed ? 16 : 0), 10, heights[i] + (i === changed ? 16 : 0), { key: i, cls: "fl lit" }))}
      {box(right[changed] - 8, 100 - heights[changed], 16, heights[changed] + 22, { cls: "ln", play: script.play(during(0.24, accept, 0.03), { rest: 0.1 }) })}
      {disc(right[changed], 118 - heights[changed] - 24, 4, { cls: "hot", play: script.play(during(0.24, accept, 0.03), { rest: 0.1 }) })}
      {outline(`M${left[changed]} ${118 - heights[changed] - 12} L${right[changed] - 10} ${118 - heights[changed] - 26}`, { cls: "ln dash", play: script.play(during(0.3, accept, 0.03), { rest: 0.1 }) })}
    </>
  );
};

/** A mock stands in for a slow or unpredictable dependency, so the code under test gets instant, scripted answers. */
export const testMock: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const swap = 0.42;
  return (
    <>
      {script.sheet()}
      {box(22, 52, 54, 46, { cls: "fl lit" })}
      {box(168, 46, 52, 58, { cls: "fl", play: script.play(until(swap)) })}
      {box(168, 46, 52, 58, { cls: "fl dashbox", play: script.play(staysFrom(swap + 0.02), { rest: 0.9 }) })}
      {box(100, 60, 38, 30, { cls: "hot", play: script.play(pop(swap + 0.04), { rest: 0.9 }) })}
      {line(76, 75, 168, 75, { cls: "ln faint", play: script.play(until(swap)) })}
      {disc(80, 75, 4.5, { cls: "hot", play: script.play(way([[80, 75, 0.08], [164, 75, 0.26], [80, 75, 0.4]], 0.42)) })}
      {range(3).map((k) => disc(80, 75, 4.5, { key: k, cls: "fl lit", play: script.play(way([[80, 75, 0.5 + k * 0.1], [102, 75, 0.54 + k * 0.1], [80, 75, 0.58 + k * 0.1]], 0.6 + k * 0.1)) }))}
    </>
  );
};

/** The same test on the same code passes some runs and fails others, so a red result stops meaning anything. */
export const testFlaky: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const runs = 8;
  const xs = spread(runs, 24, 216);
  const outcomes = range(runs).map((i) => (i === 2 || i === 5 ? false : int(0, 3) > 0));
  return (
    <>
      {script.sheet()}
      {box(88, 24, 64, 14, { cls: "fl lit" })}
      {xs.map((x, i) => {
        const t = beat(i, runs, 0.1, 0.84);
        return <g key={i}>
          {box(x - 10, 72, 20, 26, { cls: outcomes[i] ? "fl lit" : "fl", play: script.play(pop(t), { rest: 0.9 }) })}
          {!outcomes[i] && <>{line(x - 5, 80, x + 5, 90, { cls: "ln wide hot", play: script.play(pop(t), { rest: 0.9 }) })}{line(x + 5, 80, x - 5, 90, { cls: "ln wide hot", play: script.play(pop(t), { rest: 0.9 }) })}</>}
          {outcomes[i] && disc(x, 85, 3, { cls: "hot", play: script.play(pop(t), { rest: 0.9 }) })}
          {line(120, 38, x, 72, { cls: "ln faint", play: script.play(during(t - 0.04, t + 0.02, 0.01), { rest: 0.1 }) })}
        </g>;
      })}
    </>
  );
};

/** A coverage report marks which lines the tests actually ran; the lines left dark are the ones nothing checks. */
export const testCoverage: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const lines = 9;
  const ys = range(lines).map((i) => 28 + i * 12);
  const covered = range(lines).map((i) => i < 2 || int(0, 2) > 0);
  const hits = range(lines).filter((i) => covered[i]);
  const total = hits.length;
  return (
    <>
      {script.sheet()}
      {ys.map((y, i) => box(30, y - 4, 40 + ((i * 41) % 90), 8, { key: i, cls: "fl dashbox" }))}
      {hits.map((i, k) => box(30, ys[i] - 4, 40 + ((i * 41) % 90), 8, { key: i, cls: "fl lit", play: script.play(staysFrom(beat(k, total, 0.1, 0.78)), { rest: 0.9 }) }))}
      {box(184, 26, 18, 100, { cls: "fl dashbox" })}
      {range(total).map((k) => box(186, 122 - ((k + 1) * 96) / lines, 14, 96 / lines - 2, { key: k, cls: "hot", play: script.play(staysFrom(beat(k, total, 0.1, 0.78)), { rest: 0.9 }) }))}
      {disc(22, ys[hits[0]], 3.5, { cls: "hot", play: script.play(way(hits.map((i, k): Way => [22, ys[i], beat(k, total, 0.1, 0.78)]), 0.84)) })}
    </>
  );
};

/** Each test gets a fresh setup and a guaranteed teardown, so what one test creates can never leak into the next. */
export const testFixtures: MotifDraw = ({ float }) => {
  const script = new Script(float(10, 13));
  const rows = [38, 75, 112];
  const stages = [56, 120, 184];
  return (
    <>
      {script.sheet()}
      {rows.map((y, r) => <g key={r}>{stages.map((x, s) => box(x - 22, y - 12, 44, 24, { key: s, cls: s === 1 ? "fl lit" : "fl" }))}{line(78, y, 98, y, { cls: "ln faint" })}{line(142, y, 162, y, { cls: "ln faint" })}</g>)}
      {rows.map((y, r) => {
        const t = beat(r, 3, 0.08, 0.8);
        return <g key={r}>
          {disc(24, y, 5, { cls: "hot", play: script.play(way([[24, y, t], [stages[0], y, t + 0.05], [stages[1], y, t + 0.12], [stages[2], y, t + 0.2], [222, y, t + 0.25]], t + 0.26)) })}
          {disc(stages[1], y + 2, 4, { cls: "fl lit", play: script.play(during(t + 0.07, t + 0.19, 0.02), { rest: 0.1 }) })}
        </g>;
      })}
    </>
  );
};

/** To check cleanup paths, the nth call is made to fail on the nth run: every step gets its turn to go wrong. */
export const testFailNth: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const steps = 5;
  const xs = spread(steps, 56, 214);
  const runs = int(4, 5);
  const ys = range(runs).map((r) => 34 + r * (84 / (runs - 1)));
  return (
    <>
      {script.sheet()}
      {ys.map((y, r) => <g key={r}>
        {xs.map((x, s) => disc(x, y, 7, { key: s, cls: s < r ? "fl lit" : s === r ? "fl" : "fl dashbox" }))}
        {disc(24, y, 4, { cls: "hot", play: script.play(way([[24, y, beat(r, runs, 0.08, 0.82)], [xs[Math.min(r, steps - 1)], y, beat(r, runs, 0.08, 0.82) + 0.1]], beat(r, runs, 0.08, 0.82) + 0.14)) })}
        {disc(xs[Math.min(r, steps - 1)], y, 7, { cls: "hot", play: script.play(staysFrom(beat(r, runs, 0.08, 0.82) + 0.1), { rest: 0.9 }) })}
      </g>)}
    </>
  );
};

/** Seeding the clock and the random choices makes a run repeatable: the same seed replays the same events in the same order, bugs included. */
export const testDeterministicSim: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const events = 6;
  const xs = range(events).map((i) => 36 + i * 32 + int(-6, 6));
  const failing = int(2, events - 1);
  return (
    <>
      {script.sheet()}
      {[48, 100].map((y, i) => line(30, y, 214, y, { key: i, cls: "ln faint" }))}
      {disc(22, 74, 6, { cls: "hot" })}
      {xs.map((x, i) => <g key={i}>
        {disc(x, 48, 5.5, { cls: i === failing ? "hot" : "fl lit", play: script.play(pop(beat(i, events, 0.08, 0.38)), { rest: 0.9 }) })}
        {line(x, 54, x, 94, { cls: "ln dash", play: script.play(staysFrom(beat(i, events, 0.5, 0.82)), { rest: 0.9 }) })}
        {disc(x, 100, 5.5, { cls: i === failing ? "hot" : "fl lit", play: script.play(pop(beat(i, events, 0.5, 0.82) + 0.02), { rest: 0.9 }) })}
      </g>)}
      {disc(xs[failing], 100, 11, { cls: "ln", play: script.play(glow(0.8, 0.93), { rest: 0.9 }) })}
    </>
  );
};

/** Consumer and provider each check themselves against a shared contract, so a change that breaks one is caught before they meet. */
export const testContract: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const fields = 3;
  const dropped = int(0, fields - 1);
  return (
    <>
      {script.sheet()}
      {box(20, 38, 52, 74, { cls: "fl lit" })}
      {box(168, 38, 52, 74, { cls: "fl lit" })}
      {box(96, 28, 48, 94, { cls: "fl" })}
      {range(fields).map((f) => <g key={f}>{box(102, 38 + f * 26, 36, 18, { cls: "fl lit" })}{box(28, 46 + f * 20, 36, 12, { cls: "fl" })}{box(176, 46 + f * 20, 36, 12, { cls: f === dropped ? "fl dashbox" : "fl lit" })}</g>)}
      {box(176, 46 + dropped * 20, 36, 12, { cls: "hot", play: script.play(until(0.4)) })}
      {box(102, 38 + dropped * 26, 36, 18, { cls: "hot", play: script.play(glow(0.55, 0.93), { rest: 0.9 }) })}
      {range(fields).map((f) => disc(72, 52 + f * 20, 3.5, { key: f, cls: "hot", play: script.play(way([[72, 52 + f * 20, 0.08 + f * 0.04], [102, 47 + f * 26, 0.18 + f * 0.04]], 0.2 + f * 0.04)) }))}
      {range(fields).filter((f) => f !== dropped).map((f) => disc(168, 52 + f * 20, 3.5, { key: f, cls: "hot", play: script.play(way([[168, 52 + f * 20, 0.28 + f * 0.04], [138, 47 + f * 26, 0.38 + f * 0.04]], 0.4 + f * 0.04)) }))}
    </>
  );
};

/** A load test raises demand in steps and watches latency: it stays flat for a while, then bends sharply upward at the knee. */
export const testLoadRamp: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const points = 9;
  const knee = int(5, 6);
  const x = (i: number) => 30 + (i * 180) / (points - 1);
  const y = (i: number) => 112 - (i < knee ? 6 + i * 2 : 6 + knee * 2 + (i - knee) ** 2 * 7);
  return (
    <>
      {script.sheet()}
      {line(24, 120, 220, 120, { cls: "ln wide" })}
      {line(24, 24, 24, 120, { cls: "ln wide" })}
      {range(points).map((i) => box(x(i) - 8, 120 - 6 - i * 3, 16, 6 + i * 3, { key: i, cls: "fl lit", play: script.play(pop(beat(i, points, 0.08, 0.72)), { rest: 0.9 }) }))}
      {range(points - 1).map((i) => line(x(i), y(i), x(i + 1), y(i + 1), { key: i, cls: "ln wide hot", play: script.play(staysFrom(beat(i + 1, points, 0.08, 0.72)), { rest: 0.9 }) }))}
      {disc(x(knee), y(knee), 9, { cls: "ln", play: script.play(glow(beat(knee, points, 0.08, 0.72), 0.93), { rest: 0.9 }) })}
    </>
  );
};

/** Splitting the test suite across workers by how long each test takes finishes sooner than splitting by count. */
export const testSharding: MotifDraw = ({ int, float }) => {
  const script = new Script(float(11, 14));
  const workers = 3;
  const perRow = 4;
  const lengths = range(2 * perRow).map(() => int(12, 34)).sort((a, b) => b - a);
  const load = range(workers).map(() => 0);
  const placed = lengths.map((length, i) => {
    const lane = load.indexOf(Math.min(...load));
    const start = 66 + load[lane];
    load[lane] += length + 3;
    // The queue waits in two rows, each packed from the left.
    const row = Math.floor(i / perRow);
    const queued = 20 + lengths.slice(row * perRow, i).reduce((sum, earlier) => sum + earlier + 4, 0);
    return { length, lane, start, row, queued, at: beat(i, 2 * perRow, 0.12, 0.62) };
  });
  const laneY = (lane: number) => 66 + lane * 25;
  const finish = 66 + Math.max(...load) - 1;
  return (
    <>
      {script.sheet()}
      {range(workers).map((w) => line(60, laneY(w) + 11, 220, laneY(w) + 11, { key: w, cls: "ln faint" }))}
      {range(workers).map((w) => disc(46, laneY(w), 8, { key: w, cls: "fl lit" }))}
      {placed.map(({ length, row, queued, at }, i) => box(queued, 20 + row * 16, length, 12, { key: `q${i}`, cls: "fl", play: script.play(during(0.03, at), { rest: 0 }) }))}
      {placed.map(({ length, lane, start, at }, i) => box(start, laneY(lane) - 7, length, 14, { key: i, cls: "fl lit", play: script.play([{ at, o: 0, x: 220 - length - start }, { at: at + 0.02, o: 1, x: 220 - length - start }, { at: at + 0.1, o: 1 }, { at: 0.93, o: 1 }, { at: 0.97, o: 0 }]) }))}
      {line(finish, 54, finish, 128, { cls: "ln dash hot", play: script.play(staysFrom(0.78), { rest: 0.9 }) })}
    </>
  );
};

/** The same input goes to two implementations, old and new, and any difference in their outputs points straight at a bug. */
export const testDifferential: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const inputs = 3;
  const mismatch = int(1, inputs - 1);
  return (
    <>
      {script.sheet()}
      {box(88, 32, 40, 26, { cls: "fl lit" })}
      {box(88, 92, 40, 26, { cls: "fl" })}
      {line(30, 75, 88, 45, { cls: "ln faint" })}
      {line(30, 75, 88, 105, { cls: "ln faint" })}
      {range(inputs).map((k) => {
        const t = beat(k, inputs, 0.08, 0.84);
        const bad = k === mismatch;
        return <g key={k}>
          {disc(30, 75, 5, { cls: "hot", play: script.play(way([[30, 75, t], [88, 45, t + 0.08], [128, 45, t + 0.12]], t + 0.14)) })}
          {disc(30, 75, 5, { cls: "hot", play: script.play(way([[30, 75, t], [88, 105, t + 0.08], [128, 105, t + 0.12]], t + 0.14)) })}
          {box(164, 36, 34, 18, { cls: "fl lit", play: script.play(during(t + 0.12, t + 0.24, 0.015), { rest: 0.1 }) })}
          {box(164, 96, 34, 18, { cls: bad ? "hot" : "fl lit", play: script.play(during(t + 0.12, t + 0.24, 0.015), { rest: 0.1 }) })}
          {line(181, 56, 181, 94, { cls: bad ? "ln wide hot" : "ln faint", play: script.play(during(t + 0.14, t + 0.24, 0.015), { rest: 0.1 }) })}
        </g>;
      })}
    </>
  );
};

/** Bugs hide at the edges of ranges, so tests pick values just inside, on, and just outside each boundary. */
export const testBoundary: MotifDraw = ({ int, float }) => {
  const script = new Script(float(10, 13));
  const left = 76;
  const right = 164;
  const off = int(0, 1) ? right : left;
  const values = [left - 12, left, left + 12, right - 12, right, right + 12];
  const inside = (v: number) => v >= left && v <= right;
  return (
    <>
      {script.sheet()}
      {line(24, 86, 216, 86, { cls: "ln wide" })}
      {box(left, 74, right - left, 24, { cls: "band" })}
      {[left, right].map((x) => line(x, 66, x, 106, { key: x, cls: "ln wide" }))}
      {values.map((v, i) => {
        const t = beat(i, values.length, 0.1, 0.84);
        const wrong = v === off;
        return <g key={i}>
          {disc(v, 86, 6, { cls: wrong ? "hot" : inside(v) ? "fl lit" : "fl", play: script.play(pop(t), { rest: 0.9 }) })}
          {disc(v, 50, 3.4, { cls: "hot", play: script.play(wrong ? staysFrom(t + 0.04) : during(t, t + 0.06, 0.01), { rest: wrong ? 0.9 : 0.1 }) })}
        </g>;
      })}
      {disc(off, 86, 13, { cls: "ln dash", play: script.play(glow(0.84, 0.97), { rest: 0.9 }) })}
    </>
  );
};
